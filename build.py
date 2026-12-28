# 게임 파일(yaja-escape.html)을 배포용 public/index.html 로 만든다
import re, sys
src = open(sys.argv[1], encoding='utf-8').read()
title = re.search(r'<title>.*?</title>', src).group(0)
src = src.replace(title, '', 1)
head = ('<!doctype html>\n<html lang="ko">\n<head>\n<meta charset="utf-8">\n' + title +
        '\n<style>[hidden]{display:none!important}body{margin:0;font:14px system-ui,sans-serif}</style>\n'
        '<script src="/room.js"></script>\n</head>\n<body>\n')
open('public/index.html', 'w', encoding='utf-8').write(head + src + '\n</body>\n</html>\n')
