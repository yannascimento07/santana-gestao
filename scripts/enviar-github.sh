#!/bin/sh
# Automatização local do Santana Gestão. Não grava credenciais.
set -eu
cd "$(git rev-parse --show-toplevel)"
[ "$(git symbolic-ref --quiet --short HEAD || true)" = main ] || exit 0
destino='https://github.com/yannascimento07/santana-gestao.git'
[ "$(git remote get-url --push --all origin)" = "$destino" ] || { echo 'Envio suspenso. Confira o destino do repositório.' >&2; exit 1; }
[ -z "$(git status --porcelain)" ] || { echo 'Há mudanças fora do commit. Envio adiado.' >&2; exit 1; }
git diff --check origin/main HEAD
node --test test.js access.test.mjs
export GIT_TERMINAL_PROMPT=0 GH_PROMPT_DISABLED=1
if command -v gh >/dev/null && gh auth status --hostname github.com >/dev/null 2>&1; then
 git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push origin refs/heads/main:refs/heads/main
else
 git push origin refs/heads/main:refs/heads/main
fi
