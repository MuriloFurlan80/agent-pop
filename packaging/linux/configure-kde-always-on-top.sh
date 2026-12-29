#!/usr/bin/env bash
set -euo pipefail

# Configura uma regra oficial do KWin (KDE Plasma 6 Wayland/X11)
# para manter o Agent Pop SEMPRE acima de todas as janelas em todos os monitores.

RULE_ID="agent-pop-always-on-top"
RC="$HOME/.config/kwinrulesrc"

if ! command -v kwriteconfig6 >/dev/null 2>&1; then
  echo "kwriteconfig6 não encontrado — esta regra é específica para KDE Plasma 6."
  exit 0
fi

EXISTING_RULES="$(kreadconfig6 --file "$RC" --group General --key rules 2>/dev/null || true)"
if [[ ",$EXISTING_RULES," != *",$RULE_ID,"* ]]; then
  if [[ -z "$EXISTING_RULES" ]]; then
    NEW_RULES="$RULE_ID"
  else
    NEW_RULES="${EXISTING_RULES},${RULE_ID}"
  fi
  kwriteconfig6 --file "$RC" --group General --key rules "$NEW_RULES"
fi

COUNT="$(echo "${NEW_RULES:-$EXISTING_RULES}" | awk -F',' '{c=0; for(i=1;i<=NF;i++) if($i!="") c++; print c}')"
kwriteconfig6 --file "$RC" --group General --key count "$COUNT"

kwriteconfig6 --file "$RC" --group "$RULE_ID" --key Description "Agent Pop — Sempre no topo em todos os monitores"
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key wmclass "agent-pop"
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key wmclassmatch 2
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key title "Agent Pop"
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key titlematch 1
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key above true
kwriteconfig6 --file "$RC" --group "$RULE_ID" --key aboverule 2

if command -v qdbus6 >/dev/null 2>&1; then
  qdbus6 org.kde.KWin /KWin reconfigure >/dev/null 2>&1 || true
fi

echo "Regra KWin aplicada para Agent Pop em $RC!"
