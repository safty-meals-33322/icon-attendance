# -*- coding: utf-8 -*-
# ICON attendance - ZKTeco pusher
# يقرأ قاعدة البرنامج القديم (att2000.mdb) ويرفع البصمات للبرنامج الأونلاين.
# التشغيل:
#   python icon_zk_push.py            سحب ورفع (النهاردة + أمبارح)
#   python icon_zk_push.py --dry      يعرض اللى هيت رفع من غير ما يرفع
#   python icon_zk_push.py --check    يتأكد من القاعدة والتوكن
#   python icon_zk_push.py --diag     تشخيص للقراءة فقط: بيقول كل صف اتقرأ من CHECKINOUT، ولكل جهاز كام، وليه اتساب، ورد السيرفر على السحب التجريبى
#   python icon_zk_push.py --loop     يفضل شغال ويبص على طلب «اسحب دلوقتي» كل دقيقة وبيسحب لوحده كل ربع ساعة
#   python icon_zk_push.py --force    يتخطى حد الأمان لو اليوم فيه بصمات متسجلة (مثلاً بعد سحب الصبح)
# v2 (2026-12-09): أضيف --diag ، واللوج بقى بيطبع رد السيرفر كامل (dup / conflicts / unknown / bad)
import json, os, sys, time, datetime, urllib.request, traceback

BASE = os.path.dirname(os.path.abspath(__file__))
CFG = os.path.join(BASE, 'icon_zk_config.json')
LOG = os.path.join(BASE, 'icon_zk_push.log')
DIAG = os.path.join(BASE, 'icon_zk_diag.txt')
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

def direction(sensor, ctype):
    s = str(sensor or '').strip()
    k = str(ctype or '').strip().upper()
    if s == '101':
        return 'I'
    if s == '102':
        return 'O'
    if k in ('0', 'I', 'IN', 'CHECK-IN'):
        return 'I'
    if k in ('1', 'O', 'OUT', 'CHECK-OUT'):
        return 'O'
    return ''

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
        dirn = direction(sensor, ctype)
        out.setdefault(d, set()).add(code + '@' + hm + ('@' + dirn if dirn else ''))
    return {k: sorted(v) for k, v in out.items()}, unknown

def read_raw(mdb, since):
    conn = connect(mdb)
    cur = conn.cursor()
    cur.execute("select USERID, CHECKTIME, SENSORID, CHECKTYPE from CHECKINOUT where CHECKTIME >= ? order by CHECKTIME", since)
    rows = cur.fetchall()
    cur.execute("select USERID, BADGENUMBER, NAME from USERINFO")
    info = {}
    for r in cur.fetchall():
        try:
            info[int(r[0])] = (str(r[1]).strip() if r[1] is not None else '', str(r[2] or '').strip())
        except Exception:
            pass
    tot = None
    try:
        cur.execute("select count(*), min(CHECKTIME), max(CHECKTIME) from CHECKINOUT")
        tot = cur.fetchone()
    except Exception as e:
        tot = ('?', '?', str(e))
    conn.close()
    return rows, info, tot

def diag(c):
    out = []
    def w(s):
        out.append(str(s))
    mdb = c.get('mdb', r'D:\ZKTeco\att2000.mdb')
    w('== ICON ZK diag  ' + datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S'))
    w('script: icon_zk_push.py v2 (diag)')
    w('mdb: ' + mdb)
    if not os.path.exists(mdb):
        w('!! الملف مش موجود')
        return diag_out(out)
    try:
        st = os.stat(mdb)
        w('mdb size=' + str(st.st_size) + '  modified=' + datetime.datetime.fromtimestamp(st.st_mtime).strftime('%Y-%m-%d %H:%M:%S'))
    except Exception as e:
        w('mdb stat error: ' + str(e))
    since = (datetime.datetime.now() - datetime.timedelta(days=DAYS_BACK - 1)).replace(hour=0, minute=0, second=0, microsecond=0)
    w('window since=' + since.strftime('%Y-%m-%d %H:%M'))
    try:
        rows, info, tot = read_raw(mdb, since)
    except Exception as e:
        w('!! فشل قراءة القاعدة: ' + str(e))
        return diag_out(out)
    w('USERINFO users=' + str(len(info)))
    w('CHECKINOUT all rows=' + str(tot[0]) + '  min=' + str(tot[1]) + '  max=' + str(tot[2]))
    w('rows in window=' + str(len(rows)))
    byday, bysensor, bytype, codes, dirs, nomap = {}, {}, {}, {}, {}, {}
    for uid, t, sensor, ctype in rows:
        try:
            if isinstance(t, str):
                t = datetime.datetime.fromisoformat(t)
            d = t.strftime('%Y-%m-%d')
            hm = t.strftime('%H:%M')
        except Exception:
            d, hm = '?', '?'
        byday[d] = byday.get(d, 0) + 1
        s = str(sensor or '').strip()
        bysensor[s] = bysensor.get(s, 0) + 1
        k = str(ctype or '').strip().upper()
        bytype[k] = bytype.get(k, 0) + 1
        try:
            ent = info.get(int(uid))
        except Exception:
            ent = None
        code = ent[0] if ent else ''
        if not code:
            nomap[uid] = nomap.get(uid, 0) + 1
        dirn = direction(sensor, ctype)
        dirs[dirn or '-'] = dirs.get(dirn or '-', 0) + 1
        key = code or ('uid:' + str(uid))
        codes.setdefault(d, {})
        codes[d][key] = codes[d].get(key, 0) + 1
    w('per day rows: ' + json.dumps(byday, ensure_ascii=False, sort_keys=True))
    w('per SENSORID rows: ' + json.dumps(bysensor, ensure_ascii=False, sort_keys=True))
    w('per CHECKTYPE rows: ' + json.dumps(bytype, ensure_ascii=False, sort_keys=True))
    w('direction I/O/none: ' + json.dumps(dirs, ensure_ascii=False, sort_keys=True))
    w('USERIDs بدون كود (مش فى USERINFO أو BADGENUMBER فاضى): ' + str(len(nomap)))
    if nomap:
        w('  ' + json.dumps(dict(list(nomap.items())[:15]), ensure_ascii=False))
    for d in sorted(codes):
        cm = codes[d]
        w('day ' + d + ': rows=' + str(byday.get(d, 0)) + ' distinct codes=' + str(len(cm)))
        w('  ' + ' '.join('%s(%d)' % (k, v) for k, v in sorted(cm.items())[:80]))
    try:
        days, unknown = read_punches(mdb, since)
    except Exception as e:
        w('!! read_punches failed: ' + str(e))
        return diag_out(out)
    w('items the script would push: ' + json.dumps({d: len(v) for d, v in days.items()}, ensure_ascii=False, sort_keys=True) + '  unmapped=' + str(unknown))
    for d in sorted(days):
        try:
            r = rpc('att_punch_push', {'p_token': c['token'], 'p_date': d, 'p_items': days[d], 'p_force': False, 'p_dry': True}, c)
            w('RPC dry ' + d + ' items=' + str(len(days[d])) + ' -> ' + json.dumps(r, ensure_ascii=False)[:1200])
        except Exception as e:
            w('RPC dry ' + d + ' FAILED: ' + str(e))
    return diag_out(out)

def diag_out(out):
    txt = '\n'.join(out)
    try:
        with open(DIAG, 'w', encoding='utf-8') as f:
            f.write(txt + '\n')
        txt = txt + '\n\nمحفوظ فى: ' + DIAG
    except Exception as e:
        txt = txt + '\n\n(تعذر الحفظ: ' + str(e) + ')'
    print(txt)
    return 0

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
            log(d + ': added=' + str(r.get('added')) + ' total=' + str(r.get('total')) + ' ver=' + str(r.get('ver'))
                + ' dup=' + str(r.get('dup')) + ' conflicts=' + str(r.get('conflicts'))
                + ' unknown=' + str(r.get('unknown')) + ' bad=' + str(r.get('bad'))
                + (' (unchanged)' if r.get('unchanged') else '')
                + (('  unknown_sample=' + json.dumps(r.get('unknown_sample'), ensure_ascii=False)) if r.get('unknown') else ''))
        elif r.get('err') == 'locked':
            log(d + ': الشهر مقفول - تم التجاهل')
        elif r.get('err') == 'sanity':
            log(d + ': السيرفر رفض اليوم كله (sanity) - added=' + str(r.get('added')) + ' existing=' + str(r.get('existing'))
                + ' جرّب --force')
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
    if '--diag' in sys.argv:
        return diag(c)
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
