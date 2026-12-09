# -*- coding: utf-8 -*-
# ICON attendance - ZKTeco device probe (read only)
# Opens a TCP connection to each machine and asks it for its name, time and punch count.
# Writes nothing to the devices, nothing to att2000.mdb, nothing to the app.
import socket, sys

PORT = 4370
DEVS = [('in', '192.168.1.190'), ('out', '192.168.1.40'), ('out-alt', '192.168.1.140')]

def tcp(ip):
    try:
        s = socket.create_connection((ip, PORT), timeout=4)
        s.close()
        return 'open'
    except Exception as e:
        return 'closed (%s)' % e

def probe(ip):
    try:
        from zk import ZK
    except Exception as e:
        return 'pyzk not installed (%s)' % e
    z = ZK(ip, port=PORT, timeout=6, password=0, force_udp=False, ommit_ping=True)
    conn = None
    try:
        conn = z.connect()
        name = conn.get_device_name()
        t = conn.get_time()
        atts = conn.get_attendance()
        last = ''
        if atts:
            a = atts[-1]
            last = '  last=%s user=%s' % (getattr(a, 'timestamp', ''), getattr(a, 'user_id', ''))
        return 'login OK  name=%s  time=%s  punches=%d%s' % (name, t, len(atts), last)
    except Exception as e:
        return 'login FAILED  %s: %s' % (type(e).__name__, e)
    finally:
        try:
            if conn:
                conn.disconnect()
        except Exception:
            pass

def main():
    print('ICON device probe - read only, nothing is written anywhere')
    print('')
    for label, ip in DEVS:
        print('[%s] %s' % (label, ip))
        print('  tcp %d: %s' % (PORT, tcp(ip)))
        print('  %s' % probe(ip))
        print('')
    print('done')

if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('error: %s' % e)
    try:
        input('Press Enter to close...')
    except Exception:
        pass
