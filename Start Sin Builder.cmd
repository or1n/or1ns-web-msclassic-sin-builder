@echo off
title MSClassic Hub
rem the Sin Builder is served by the hub
set "PAGE=sin-builder"
if /i "%~1"=="/noopen" set "PAGE=/noopen"
call "%~dp0..\hub\Start MSClassic Hub.cmd" %PAGE%
