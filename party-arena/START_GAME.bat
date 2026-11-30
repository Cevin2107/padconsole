@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 22.12 or later, then retry. & pause & exit /b 1)
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22 || a===22 && b>=12 ? 0 : 1)" || (echo Node.js 22.12 or later required. & pause & exit /b 1)
if not exist node_modules\tsx (echo First installation needs Internet. & call npm ci || exit /b 1)
if not exist dist\index.html (call npm run build || exit /b 1)
node scripts/launch.mjs
pause

