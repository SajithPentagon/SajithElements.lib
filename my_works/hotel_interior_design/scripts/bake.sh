#!/bin/sh
# Runs one Blender script in the background and waits for it:  sh scripts/bake.sh lobby [--fast]
n=$1; shift; mkdir -p blender/out; rm -f blender/out/$n.log
"$LOCALAPPDATA/Microsoft/WindowsApps/blender-launcher.exe" -b --factory-startup --python "$(cygpath -m "$PWD")/blender/$n.py" -- "$@"
until grep -qE " (done|Error)" blender/out/$n.log 2>/dev/null; do sleep 2; done; cat blender/out/$n.log
