#!/usr/bin/env bash
# Sube el número de versión: los navegadores bajan los archivos nuevos y
# las páginas abiertas se recargan solas (ven version.json).
set -e
cd "$(dirname "$0")"
v=$(date +%y%m%d%H%M)
sed -i "s#?v=[0-9]*#?v=$v#g" index.html
sed -i "s#<meta name=\"version\" content=\"[0-9]*\">#<meta name=\"version\" content=\"$v\">#" index.html
printf '{ "v": "%s" }\n' "$v" > version.json
echo "Versión $v"
