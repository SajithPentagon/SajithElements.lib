#!/bin/sh
# every light bake at full quality, one after another, then the light copies for the page
for n in ${@:-lobby suite restaurant hotel}; do sh scripts/bake.sh $n; done; node scripts/compress.mjs $@
