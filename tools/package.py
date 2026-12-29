"""Builds dist/: .mcaddon always, .levipack when the native library is given.
usage: python tools/package.py [path/to/libminefamily.so]"""
import sys,os,zipfile
os.makedirs('dist',exist_ok=True)
with zipfile.ZipFile('dist/MineFamily.mcaddon','w',zipfile.ZIP_DEFLATED) as z:
    for root,_,files in os.walk('addon'):
        for f in files:z.write(os.path.join(root,f),os.path.relpath(os.path.join(root,f),'addon'))
if len(sys.argv)>1:
    with zipfile.ZipFile('dist/MineFamily-arm64-v8a.levipack','w',zipfile.ZIP_DEFLATED) as z:
        z.write(sys.argv[1],'minefamily/libminefamily.so')
        for f in ['manifest.json','icon.png']:z.write('native/'+f,'minefamily/'+f)
