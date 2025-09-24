@echo off
cd app
echo Installing dependencies...
npm install
echo Starting Network Traffic Monitor...
start http://localhost:3001
npm run tun
