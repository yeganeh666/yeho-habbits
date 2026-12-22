#!/bin/bash
set -euo pipefail
umask 077
cd /opt/yeho-habbits
base=https://api.github.com/repos/yeganeh666/yeho-habbits
get() { curl --fail --silent --show-error --retry 2 --max-time 120 "$@"; }
ref=$(get "$base/git/ref/heads/yeho-bundle" | jq -er .object.sha)
[[ $ref =~ ^[0-9a-f]{40}$ ]]
if [[ -f deployed && $(cut -d' ' -f1 deployed) == "$ref" ]]; then exit 0; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cd "$tmp"
for file in manifest manifest.sig; do
  get -H 'Accept: application/vnd.github.raw+json' "$base/contents/$file?ref=$ref" -o "$file"
done
ssh-keygen -Y verify -f /opt/yeho-habbits/signers -I actions -n yeho-habbits -s manifest.sig < manifest
read -r run sha checksum < manifest
[[ $run =~ ^[0-9]+$ && $sha =~ ^[0-9a-f]{40}$ && $checksum =~ ^[0-9a-f]{64}$ ]]
if [[ -f /opt/yeho-habbits/deployed ]]; then
  (( run > $(cut -d' ' -f2 /opt/yeho-habbits/deployed) )) || exit 0
fi
get -H 'Accept: application/vnd.github.raw+json' "$base/contents/bundle.enc?ref=$ref" -o bundle.enc
echo "$checksum  bundle.enc" | sha256sum -c -
openssl enc -d -aes-256-cbc -pbkdf2 -pass file:/opt/yeho-habbits/pass -in bundle.enc -out app.tgz
/opt/yeho-habbits/deploy.sh < app.tgz
echo "$ref $run $sha" > /opt/yeho-habbits/deployed
