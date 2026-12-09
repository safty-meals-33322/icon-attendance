# -*- coding: utf-8 -*-
# ICON attendance - ZKTeco pusher
# يقرأ قاعدة البرنامج القديم (att2000.mdb) ويرفع البصمات للبرنامج الأونلاين.
# التشغيل:
#   python icon_zk_push.py            سحب ورفع (النهاردة + أمبارح)
#   python icon_zk_push.py --dry      يعرض اللى هيت رفع من غير ما يرفع
#   python icon_zk_push.py --check    يتأكد من القاعدة والتوكن
#   python icon_zk_push.py --loop     يفضل شغال ويبص على طلب «اسحب دلوقتي» كل دقيقة وبيسحب لوحده كل ربع ساعة
#   python icon_zk_push.py --force    يتخطى حد الأمان لو اليوم فيه بصمات متسجلة (مثلاً بعد سحب الصبح)
import json, os, sys, time, datetime, urllib.request, traceback

BASE = os.path.dirname(os.path.abspath(__file__))
CFG = os.path.join(BASE, 'icon_zk_config.json')
LOG = os.path.join(BASE, 'icon_zk_push.log')
DAYS_BACK = 2
AUTO_EVERY = 15 * 60

def log(msg):
    line = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S') + '  ' + str(msg)
    try:
        with open(LOG, 'a', encoding='utf-8') as f:
            f.write(line + '\n')
    except Exception:
        pass
    if '--quiet' not in sys.argv:
        print(line)

def cfg():
    with open(CFG, encoding='utf-8') as f:
        return json.load(f)

def rpc(name, payload, c):
    req = urllib.request.Request(
        c['url'].rstrip('/') + '/rest/v1/rpc/' + name,
        data=json.dumps(payload).encode('utf-8'),
        headers={'apikey': c['key'], 'Authorization': 'Bearer ' + c['key'],
                 'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))

def connect(mdb):
    import pyodbc
    last = None
    for drv in ('Microsoft Access Driver (*.mdb, *.accdb)', 'Microsoft Access Driver (*.mdb)'):
        try:
            return pyodbc.connect('DRIVER={%s};DBQ=%s;' % (drv, mdb), autocommit=True, timeout=15)
        except Exception as e:
            last = e
    raise last

def read_punches(mdb, since):
    conn = connect(mdb)
    cur = conn.cursor()
    cur.execute("select USERID, CHECKTIME, SENSORID, CHECKTYPE from CHECKINOUT where CHECKTIME >= ?", since)
    rows = cur.fetchall()
    cur.execute("select USERID, BADGENUMBER from USERINFO")
    badge = {}
    for r in cur.fetchall():
        try:
            badge[int(r[0])] = str(r[1]).strip()
        except Exception:
            pass
    conn.close()
    out, unknown = {}, 0
    for uid, t, sensor, ctype in rows:
        code = badge.get(int(uid))
        if not code:
            unknown += 1
            continue
        if isinstance(t, str):
            t = datetime.datetime.fromisoformat(t)
        d = t.strftime('%Y-%m-%d')
        hm = t.strftime('%H:%M')
        s = str(sensor or '').strip()
        k = str(ctype or '').strip().upper()
        if s == '101':
            dirn = 'I'
        elif s == '102':
            dirn = 'O'
        elif k in ('0', 'I', 'IN', 'CHECK-IN'):
            dirn = 'I'
        elif k in ('1', 'O', 'OUT', 'CHECK-OUT'):
            dirn = 'O'
        else:
            dirn = ''
        out.setdefault(d, set()).add(code + '@' + hm + ('@' + dirn if dirn else ''))
    return {k: sorted(v) for k, v in out.items()}, unknown

def push_all(c, dry=False, force=False):
    mdb = c.get('mdb', r'D:\ZKTeco\att2000.mdb')
    if not os.path.exists(mdb):
        log('مش لاقى القاعدة: ' + mdb)
        return -1
    since = (datetime.datetime.now() - datetime.timedelta(days=DAYS_BACK - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    days, unknown = read_punches(mdb, since)
    total = 0
    for d in sorted(days):
        items = days[d]
        if dry:
            log('DRY ' + d + ' items=' + str(len(items)) + '  ' + ' '.join(items[:5]) + (' ...' if len(items) > 5 else ''))
            total += len(items)
            continue
        try:
            r = rpc('att_punch_push', {'p_token': c['token'], 'p_date': d, 'p_items': items, 'p_force': bool(force)}, c)
        except Exception as e:
            log(d + ': فشل الاتصال - ' + str(e))
            continue
        if r.get('ok'):
            total += int(r.get('added') or 0)
            log(d + ': added=' + str(r.get('added')) + ' total=' + str(r.get('total')) + ' ver=' + str(r.get('ver')) + (' (unchanged)' if r.get('unchanged') else ''))
        elif r.get('err') == 'locked':
            log(d + ': الشهر مقفول - تم التجاهل')
        else:
            log(d + ': رفض - ' + json.dumps(r, ensure_ascii=False))
    log('خلص: added=' + str(total) + ((' ; أرقام مش معروفة=' + str(unknown)) if unknown else ''))
    return total

def state(c):
    try:
        return rpc('att_zk_cmd', {'p_token': c['token'], 'p_action': 'state'}, c)
    except Exception:
        return None

def done(c, text, added):
    try:
        rpc('att_zk_cmd', {'p_token': c['token'], 'p_action': 'done', 'p_result': text, 'p_added': int(added)}, c)
    except Exception:
        pass

def main():
    c = cfg()
    if '--check' in sys.argv:
        st = state(c)
        log('التوكن: ' + ('تمام' if st and st.get('ok') else 'مش شغال'))
        mdb = c.get('mdb', r'D:\ZKTeco\att2000.mdb')
        log('القاعدة: ' + mdb + ' -> ' + ('موجودة' if os.path.exists(mdb) else 'مش موجودة'))
        days, unknown = read_punches(mdb, datetime.datetime.now() - datetime.timedelta(days=1))
        for d in sorted(days):
            log('  ' + d + ': ' + str(len(days[d])) + ' بصمة')
        return
    if '--loop' in sys.argv:
        log('loop start - auto pull every 15 minutes')
        last = 0
        while True:
            try:
                st = state(c)
                if st and st.get('req_at'):
                    log('طلب سحب من البرنامج')
                    n = push_all(c, False, '--force' in sys.argv)
                    done(c, 'added ' + str(n), max(n, 0))
                    last = time.time()
                elif time.time() - last >= AUTO_EVERY:
                    log('سحب تلقائي')
                    n = push_all(c, False, '--force' in sys.argv)
                    done(c, 'auto added ' + str(n), max(n, 0))
                    last = time.time()
            except Exception:
                log(traceback.format_exc())
            time.sleep(60)
        return
    n = push_all(c, '--dry' in sys.argv, '--force' in sys.argv)
    if '--dry' not in sys.argv and n >= 0:
        done(c, 'manual added ' + str(n), n)

if __name__ == '__main__':
    try:
        main()
    except Exception:
        log(traceback.format_exc())
        sys.exit(1)
