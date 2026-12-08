/* Verge3D Puzzles Logic for Modular Shelving Configurator
 * Synchronized with visual_logic.xml procedures so every parameter can be
 * edited or replaced inside the Verge3D Puzzles Editor.
 */

export const createPL = (v3d = window.v3d) => {
    const PL = {};

    if (v3d && !globalThis['__V3D_MODULE__']) {
        v3d.PL = v3d.puzzles = PL;
    }

    PL.procedures = PL.procedures || {};
    PL.loadedLibraries = PL.loadedLibraries || [];

    PL.execInitPuzzles = function (options) {
        return {
            initOptions: {
                useCompAssets: false,
                useFullscreen: true,
                useBkgTransp: false,
                preserveDrawBuf: false,
                fadeAnnotations: true,
                useHDR: true,
                useMSAA: true,
                preventRetina: false,
                useCustomPreloader: false,
            }
        };
    };

    PL.init = function (appInstance, initOptions) {
        const scene = appInstance.scene;
        const _pGlob = {
            curBays: 3,
            curLevels: 5,
            curPreset: 'mixed',
            curStyling: 'show',
            curShelfMat: 'Line Wood Brown',
            curPoleMat: 'Black_Metal_Mirror',
            materialsCache: new Map(),
            camAnim: null,
        };

        function getObj(name) {
            return scene.getObjectByName(name);
        }

        function setVisible(name, visible) {
            const obj = getObj(name);
            if (obj) obj.visible = Boolean(visible);
        }

        function setMorphFactor(objName, targetName, factor) {
            const obj = getObj(objName);
            if (!obj) return;
            obj.traverse(node => {
                if (node.morphTargetDictionary && node.morphTargetInfluences) {
                    const idx = node.morphTargetDictionary[targetName];
                    if (typeof idx === 'number') {
                        node.morphTargetInfluences[idx] = factor;
                    }
                }
            });
        }

        function setObjRotationDeg(objName, rxDeg, ryDeg, rzDeg) {
            const obj = getObj(objName);
            if (!obj) return;
            const d2r = Math.PI / 180;
            // In glTF/Three.js (Y-up), Blender Z-rotation maps to Y-rotation
            // and Blender X-rotation maps to X-rotation.
            obj.rotation.set(rxDeg * d2r, rzDeg * d2r, ryDeg * d2r);
        }

        function applyBays(baysCount) {
            const count = Math.max(1, Math.min(6, Math.round(Number(baysCount) || 3)));
            _pGlob.curBays = count;
            for (let b = 2; b <= 6; b++) {
                setMorphFactor('Modular_Shelving', `Bay_${b}`, count >= b ? 1 : 0);
            }
            applyPreset(_pGlob.curPreset);
            applyStyling(_pGlob.curStyling);
        }

        function applyLevels(levelsCount) {
            const count = Math.max(3, Math.min(7, Math.round(Number(levelsCount) || 5)));
            _pGlob.curLevels = count;
            for (let l = 4; l <= 7; l++) {
                setMorphFactor('Modular_Shelving', `Level_${l}`, count >= l ? 1 : 0);
            }
            applyStyling(_pGlob.curStyling);
        }

        function applyPreset(presetId) {
            _pGlob.curPreset = presetId || 'mixed';

            setVisible('Bay1_Door_Carcass', false);
            setVisible('Bay1_Door_Left', false);
            setVisible('Bay1_Door_Right', false);
            setVisible('Bay3_Drawers_Carcass', false);
            setVisible('Bay3_Drawers', false);
            setVisible('Bay2_Desk_Carcass', false);
            setVisible('Bay2_Desk_Flap', false);

            if (_pGlob.curPreset === 'mixed' || _pGlob.curPreset === 'storage') {
                setVisible('Bay1_Door_Carcass', true);
                setVisible('Bay1_Door_Left', true);
                setVisible('Bay1_Door_Right', true);
            }

            if (_pGlob.curBays >= 3 && (_pGlob.curPreset === 'mixed' || _pGlob.curPreset === 'home_office')) {
                setVisible('Bay3_Drawers_Carcass', true);
                setVisible('Bay3_Drawers', true);
            }

            if (_pGlob.curBays >= 2 && _pGlob.curPreset === 'home_office') {
                setVisible('Bay2_Desk_Carcass', true);
                setVisible('Bay2_Desk_Flap', true);
            }
        }

        function applyFrontsOpen(frontState) {
            const isOpen = frontState === 'open' || frontState === true;
            setMorphFactor('Bay3_Drawers', 'Open_Drawers', isOpen ? 1 : 0);
            setObjRotationDeg('Bay1_Door_Left', 0, 0, isOpen ? -95 : 0);
            setObjRotationDeg('Bay1_Door_Right', 0, 0, isOpen ? 95 : 0);
            setObjRotationDeg('Bay2_Desk_Flap', isOpen ? 90 : 0, 0, 0);
        }

        function applyStyling(stylingState) {
            _pGlob.curStyling = stylingState || 'show';
            const showAll = _pGlob.curStyling === 'show';

            setVisible('Styling_Planter', showAll);
            setVisible('Styling_Planter_Soil', showAll);
            setVisible('Styling_SnakePlant', showAll);
            setVisible('Styling_Books', showAll && _pGlob.curBays >= 2);
            setVisible('Styling_Vase_Cream', showAll && _pGlob.curBays >= 2);
            setVisible('Styling_Vase_Terra', showAll && _pGlob.curBays >= 3);
            setVisible('Styling_Bowl_Cream', showAll && _pGlob.curBays >= 3);
            setVisible('Styling_Vase_Dark', showAll && _pGlob.curLevels >= 5);
        }

        function assignMat(objName, matName, matIndex) {
            if (!objName || !matName) return;
            const isMaterialInScene = (mat) => v3d.SceneUtils.getMaterialsByName(appInstance, mat.name).some(m => m === mat);
            const mat = _pGlob.materialsCache.get(matName) || v3d.SceneUtils.getMaterialByName(appInstance, matName);
            if (!mat) return;

            const obj = getObj(objName);
            if (!obj) return;

            const objsM = typeof obj.resolveMultiMaterial === 'function'
                ? obj.resolveMultiMaterial()
                : [obj];

            let objM;
            if (Number.isInteger(matIndex)) {
                if (matIndex >= 1 && matIndex <= objsM.length) {
                    objM = objsM[matIndex - 1];
                } else {
                    return;
                }
            } else {
                objM = objsM[0];
            }

            const oldMat = objM && objM.material;
            if (!oldMat) return;
            objM.material = mat;

            if (!isMaterialInScene(oldMat)) {
                _pGlob.materialsCache.set(oldMat.name, oldMat);
            }
            if (_pGlob.materialsCache.has(mat.name) && isMaterialInScene(mat)) {
                _pGlob.materialsCache.delete(mat.name);
            }
        }

        function ensureMeshTangents(objName) {
            const obj = getObj(objName);
            if (!obj) return;
            const meshes = typeof obj.resolveMultiMaterial === 'function'
                ? obj.resolveMultiMaterial()
                : [obj];
            for (const mesh of meshes) {
                const geom = mesh && mesh.geometry;
                if (!geom || !geom.attributes || !geom.attributes.position) continue;
                if (!geom.attributes.tangent && geom.index && geom.attributes.uv && typeof geom.computeTangents === 'function') {
                    geom.computeTangents();
                }
                const tanAttr = geom.attributes.tangent;
                const normAttr = geom.attributes.normal;
                if (tanAttr && normAttr) {
                    let fixed = false;
                    for (let i = 0; i < tanAttr.count; i++) {
                        const tx = tanAttr.getX(i);
                        const ty = tanAttr.getY(i);
                        const tz = tanAttr.getZ(i);
                        if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(tz) || (tx * tx + ty * ty + tz * tz) < 1e-6) {
                            const nx = normAttr.getX(i) || 0;
                            const ny = normAttr.getY(i) || 1;
                            const nz = normAttr.getZ(i) || 0;
                            // Build an orthonormal tangent perpendicular to the vertex normal
                            let ax = Math.abs(nx) < 0.9 ? 1 : 0;
                            let ay = Math.abs(nx) < 0.9 ? 0 : 1;
                            let az = 0;
                            let cx = ny * az - nz * ay;
                            let cy = nz * ax - nx * az;
                            let cz = nx * ay - ny * ax;
                            const len = Math.hypot(cx, cy, cz) || 1;
                            tanAttr.setXYZW(i, cx / len, cy / len, cz / len, 1);
                            fixed = true;
                        }
                    }
                    if (fixed) tanAttr.needsUpdate = true;
                }
            }
        }

        function applyShelfMaterial(shelfMatName) {
            const matName = shelfMatName || _pGlob.curShelfMat;
            _pGlob.curShelfMat = matName;
            const woodenTargets = [
                'Modular_Shelving',
                'Bay1_Door_Carcass',
                'Bay1_Door_Left',
                'Bay1_Door_Right',
                'Bay2_Desk_Carcass',
                'Bay2_Desk_Flap',
                'Bay3_Drawers_Carcass',
                'Bay3_Drawers',
            ];
            for (const objName of woodenTargets) {
                ensureMeshTangents(objName);
                assignMat(objName, matName, 1);
            }
        }

        function applyPoleMaterial(poleMatName) {
            const matName = poleMatName || _pGlob.curPoleMat;
            _pGlob.curPoleMat = matName;
            for (const objName of ['Modular_Shelving', 'Bay1_Door_Left', 'Bay1_Door_Right', 'Bay3_Drawers']) {
                assignMat(objName, matName, 2);
            }
            assignMat('Bay2_Desk_Flap', matName, 3);
        }

        function resetView() {
            const posObj = getObj('Camera_Reset_Pos');
            const tgtObj = getObj('Camera_Reset_Target');
            if (!posObj || !tgtObj || !appInstance.camera) return;

            const toPos = posObj.getWorldPosition(new v3d.Vector3());
            const toTgt = tgtObj.getWorldPosition(new v3d.Vector3());

            if (appInstance.controls && typeof appInstance.controls.tween === 'function') {
                appInstance.controls.tween(toPos, toTgt, 0.7, () => {}, 1);
                return;
            }

            appInstance.camera.position.copy(toPos);
            appInstance.camera.lookAt(toTgt);
        }

        PL.procedures.applyBays = applyBays;
        PL.procedures.applyLevels = applyLevels;
        PL.procedures.applyPreset = applyPreset;
        PL.procedures.applyFrontsOpen = applyFrontsOpen;
        PL.procedures.applyStyling = applyStyling;
        PL.procedures.applyShelfMaterial = applyShelfMaterial;
        PL.procedures.applyPoleMaterial = applyPoleMaterial;
        PL.procedures.resetView = resetView;

        // Apply initial defaults
        applyBays(3);
        applyLevels(5);
        applyPreset('mixed');
        applyFrontsOpen('closed');
        applyStyling('show');
        applyShelfMaterial('Line Wood Brown');
        applyPoleMaterial('Black_Metal_Mirror');
    };

    return PL;
};
