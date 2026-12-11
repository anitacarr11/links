#!/bin/sh
# Puts the GitHub token and the editor password on the editor server. Nothing you type is shown or saved on this computer.
cd "$(dirname "$0")" || exit 1
export WRANGLER_HIDE_BANNER=true WRANGLER_SEND_METRICS=false

echo
echo "== 1. GitHub token =="
echo "Make one at https://github.com/settings/personal-access-tokens/new?name=Links+editor+server&target_name=anitacarr11&expires_in=365&contents=write"
echo "  Repository access: Only select repositories -> links. Permissions: Contents = Read and write. Then Generate token and copy it."
while :; do
  printf "Paste the token here (it stays hidden) and press Return: "
  stty -echo; read -r token; stty echo; echo
  case "$token" in github_pat_*) ;; *) echo "That isn't a fine-grained token (they start with github_pat_). Try again."; continue ;; esac
  ok=$(curl -s -H "Authorization: Bearer $token" https://api.github.com/repos/anitacarr11/links | grep -c '"push": true')
  [ "$ok" = 1 ] && break
  echo "That token can't save to the links repository. Check its settings and try again."
done
printf %s "$token" | npx --yes wrangler@4 secret put GITHUB_TOKEN 2>&1 | grep -E "Success|ERROR"
token=

echo
echo "== 2. Editor PIN =="
echo "At least 4 characters. Wrong guesses lock the login for longer each time."
while :; do
  printf "Type the PIN (hidden): "; stty -echo; read -r p1; stty echo; echo
  if [ ${#p1} -lt 4 ]; then echo "That's shorter than 4 characters. Try again."; continue; fi
  printf "Type it again: "; stty -echo; read -r p2; stty echo; echo
  [ "$p1" = "$p2" ] && break
  echo "Those didn't match. Try again."
done
printf %s "$p1" | npx --yes wrangler@4 secret put PASSWORD 2>&1 | grep -E "Success|ERROR"
p1=; p2=

echo
echo "All done. Go back to Claude and say it's done."
