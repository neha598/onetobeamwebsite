@echo off
echo ========================================================
echo Updating Verge3D Puzzles Plugin with Text Input Support
echo ========================================================
echo.

copy /Y "d:\comfy\virtaul configrator\ReusableConfiguratorUI\ReusableConfiguratorUI\buildConfiguratorUI.block" "C:\Program Files\Verge3D_for_Blender\puzzles\plugins\ReusableConfiguratorUI\buildConfiguratorUI.block"
copy /Y "d:\comfy\virtaul configrator\ReusableConfiguratorUI\ReusableConfiguratorUI\loadConfiguratorData.block" "C:\Program Files\Verge3D_for_Blender\puzzles\plugins\ReusableConfiguratorUI\loadConfiguratorData.block"

if %ERRORLEVEL% EQU 0 (
    echo.
    echo [SUCCESS] Verge3D Master Puzzles Plugin successfully updated!
    echo Now whenever you click Save in Puzzles, it will include Text Input support.
) else (
    echo.
    echo [ERROR] Could not write to Program Files.
    echo Please right-click this file and select "Run as administrator".
)

echo.
pause