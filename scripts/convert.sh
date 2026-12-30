#!/usr/bin/env sh
set -e

if [[ "$1" == categories ]]
then
    magick convert -define jpeg:size=400x400 ./sources/$1/* -thumbnail 200x200^ -gravity center -extent 200x200 +profile "*" -set filename:base "%[basename]" "./public/categories/%[filename:base].jpg"
else
    mkdir -p ./public/$1
    # `compress` keeps the chosen pictures in JPEG XL, that ImageMagick may not
    # read: work on a copy where they are back to their original format
    pictures=$(mktemp -d)
    trap 'rm -rf "$pictures"' EXIT
    for file in ./sources/$1/[1-6].*
    do
        case "$file" in
            *.jxl) djxl "$file" "$pictures/$(basename "$file" .jxl)" --quiet ;;
            *) cp "$file" "$pictures/" ;;
        esac
    done
    magick "$pictures"/[1-6].* -interlace plane -strip -quality 85 -resize 1300x600 -sharpen 0x0.5 -auto-orient -scene 1 ./public/$1/%d.jpg
    magick "$pictures"/1.* -interlace plane -strip -define jpeg:size=400x400 -thumbnail 200x200^ -auto-orient -gravity center -extent 200x200 +profile "*" ./public/$1/0.jpg
    # prepared with superadd or propose: the author of each picture is known
    if [ -f "./sources/$1/credits.json" ]
    then
        deno task --quiet credits "$1" || echo "Credits not written: complete them in data.json"
    fi
    echo "http://localhost:4000/?day=$1"
fi
