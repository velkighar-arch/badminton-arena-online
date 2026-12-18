import gi,sys;gi.require_version('Gtk','3.0');gi.require_version('WebKit2','4.1')
from gi.repository import Gtk,WebKit2,GLib
url,out,w,h,wait=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]),float(sys.argv[5]);js=open(sys.argv[6]).read() if len(sys.argv)>6 else ''
win=Gtk.OffscreenWindow();win.set_default_size(w,h);wv=WebKit2.WebView();s=wv.get_settings();s.set_enable_webgl(True);s.set_enable_write_console_messages_to_stdout(True);s.set_enable_javascript(True)
win.add(wv);win.show_all();wv.load_uri(url)
def snap():
    def done(v,res):
        surf=v.get_snapshot_finish(res);surf.write_to_png(out);print('saved',out);Gtk.main_quit()
    wv.get_snapshot(WebKit2.SnapshotRegion.VISIBLE,WebKit2.SnapshotOptions.NONE,None,done);return False
def runjs():
    if js: wv.run_javascript(js,None,None,None)
    return False
GLib.timeout_add(int((float(sys.argv[7]) if len(sys.argv)>7 else wait*0.5)*1000),runjs);GLib.timeout_add(int(wait*1000),snap);GLib.timeout_add(int(wait*1000)+25000,lambda:(print('timeout'),Gtk.main_quit()));Gtk.main()
