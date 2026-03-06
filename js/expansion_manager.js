
window.ExpansionManager = {
    scene: null,
    previewMesh: null,
    currentBuildingType: null,
    buildings: [],
    onPointerMoveObs: null,
    onPointerDownObs: null,

    config: {
        'SOLAR_ARRAY': {
            modelUrl: 'data/solar_array.json',
            cost: 500,
            description: 'Helios Solar Array - High Power Output',
            onPlace: () => {
                if (window.AresProtocol.increasePowerMax) {
                    window.AresProtocol.increasePowerMax(25);
                }
                if (window.AresProtocol.solarArrays !== undefined) {
                    window.AresProtocol.solarArrays++;
                }
            }
        },
        'ROVER_BAY': {
            modelUrl: 'data/rover_bay.json',
            cost: 750,
            description: 'Garage Rover Bay - Rapid Deployment',
            onPlace: () => {
                if (window.DroneManager.spawnDrones) {
                    window.DroneManager.spawnDrones(window.ExpansionManager.scene, 1, window.ExpansionManager.previewMesh.position);
                }
            }
        },
        'SENTINEL_TURRET': {
            modelUrl: 'data/defensive_turret.json',
            cost: 1000,
            description: 'Sentinel Defensive Turret - Automated Protection',
            onPlace: () => {
                if (window.TurretManager) {
                    window.TurretManager.addTurret(window.ExpansionManager.previewMesh);
                }
            }
        },
        'VANGUARD_HABITAT': {
            modelUrl: 'data/habitat.json',
            cost: 2000,
            description: 'Vanguard Human Habitat - +100 Population Capacity',
            onPlace: () => {
                if (window.AresProtocol.popCapacity !== undefined) {
                    window.AresProtocol.popCapacity += 100;
                }
            }
        },
        'HYDROS_EXTRACTOR': {
            modelUrl: 'data/water_extractor.json',
            cost: 1500,
            description: 'Hydros Water Extractor - Automated Hydration',
            onPlace: () => {
                if (window.AresProtocol.extractors !== undefined) {
                    window.AresProtocol.extractors++;
                }
            }
        },
        'ATMOSPHERIC_SCRUBBER': {
            modelUrl: 'data/scrubber.json',
            cost: 1200,
            description: 'Atmospheric Scrubber - Oxygen Generation',
            onPlace: () => {
                if (window.AresProtocol.scrubbers !== undefined) {
                    window.AresProtocol.scrubbers++;
                }
            },
            onDestroy: () => { window.AresProtocol.scrubbers--; }
        },
        'BIODOME': {
            modelUrl: 'data/greenhouse.json',
            cost: 1500,
            description: 'BioDome Greenhouse - Food Production',
            onPlace: () => {
                if (window.AresProtocol.greenhouses !== undefined) {
                    window.AresProtocol.greenhouses++;
                }
            },
            onDestroy: () => { window.AresProtocol.greenhouses--; }
        },
        'SCIENCE_HUB': {
            modelUrl: 'data/science_hub.json',
            cost: 4000,
            description: 'Zenith Science Center - Tech Research Hub',
            onPlace: () => {
                window.AresProtocol.researchLevel = Math.max(1, window.AresProtocol.researchLevel);
            },
            onDestroy: () => {
                window.AresProtocol.researchLevel = 0;
            }
        }
    },

    init: function (scene) {
        this.scene = scene;
        console.log("Expansion Manager Initialized.");
    },

    startPlacing: async function (type) {
        if (this.previewMesh) {
            this.cancelPlacing();
        }

        const buildingData = this.config[type];
        if (!buildingData) return;

        // Check resources first
        if (window.AresProtocol.getResources() < buildingData.cost) {
            console.log("Insufficient Resources for " + type);
            return;
        }

        this.currentBuildingType = type;

        try {
            const response = await fetch(buildingData.modelUrl);
            const data = await response.json();

            this.previewMesh = window.ModelLoader.loadProceduralModel(this.scene, data, [0, 0, 0]);
            this.previewMesh.isPickable = false;

            // Apply ghost effect
            this.previewMesh.getChildMeshes().forEach(m => {
                m.visibility = 0.4;
                m.isPickable = false;
                if (!m.material) {
                    m.material = new BABYLON.StandardMaterial("ghostMat", this.scene);
                }
                const ghostMat = m.material.clone("ghostMatInstance");
                ghostMat.alpha = 0.4;
                ghostMat.emissiveColor = new BABYLON.Color3(0, 0.5, 1);
                m.material = ghostMat;
            });

            // "Stick to cursor" method using hit-testing against terrain
            this.onPointerMoveObs = this.scene.onPointerObservable.add((pointerInfo) => {
                if (pointerInfo.type === BABYLON.PointerEventTypes.POINTERMOVE) {
                    const pickInfo = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (mesh) => mesh.name === "mars_terrain");
                    if (pickInfo.hit && this.previewMesh) {
                        this.previewMesh.position.x = pickInfo.pickedPoint.x;
                        this.previewMesh.position.z = pickInfo.pickedPoint.z;
                        this.previewMesh.position.y = window.AresProtocol.getHeightAtCoordinates(pickInfo.pickedPoint.x, pickInfo.pickedPoint.z) + 0.05;
                    }
                }
            });

            this.onPointerDownObs = this.scene.onPointerObservable.add((pointerInfo) => {
                if (pointerInfo.type === BABYLON.PointerEventTypes.POINTERDOWN) {
                    // Left click to place
                    if (pointerInfo.event.button === 0) {
                        const pickInfo = this.scene.pick(this.scene.pointerX, this.scene.pointerY, (mesh) => mesh.name === "mars_terrain");
                        if (pickInfo.hit && this.previewMesh) {
                            this.placeBuilding();
                        }
                    }
                    // Right click to cancel
                    else if (pointerInfo.event.button === 2) {
                        this.cancelPlacing();
                    }
                }
            });
        } catch (err) {
            console.error("Failed to load expansion model:", err);
        }
    },

    placeBuilding: function () {
        const config = this.config[this.currentBuildingType];
        window.AresProtocol.subtractResources(config.cost);

        // Solidify the placed mesh
        this.previewMesh.getChildMeshes().forEach(m => {
            m.visibility = 1.0;
            // Remove the ghost tint
            if (m.material && m.material.name.includes("ghostMatInstance")) {
                m.material.emissiveColor = new BABYLON.Color3(0, 0, 0);
                m.material.alpha = 1.0;
            }
        });

        this.buildings.push({
            type: this.currentBuildingType,
            mesh: this.previewMesh,
            hp: 25,
            maxHp: 25
        });

        config.onPlace();

        this.previewMesh = null;
        this.stopObserving();
        console.log(`${this.currentBuildingType} constructed.`);
    },

    getBuildingAt: function (position) {
        // Find building close to this position
        return this.buildings.find(b => BABYLON.Vector3.Distance(b.mesh.position, position) < 5);
    },

    destroyBuilding: function (building) {
        console.log(`STRUCTURE COLLAPSE: ${building.type} destroyed.`);
        const config = this.config[building.type];
        if (config && config.onDestroy) {
            config.onDestroy();
        }

        building.mesh.dispose();
        const index = this.buildings.indexOf(building);
        if (index > -1) {
            this.buildings.splice(index, 1);
        }
    },

    cancelPlacing: function () {
        if (this.previewMesh) {
            this.previewMesh.dispose();
            this.previewMesh = null;
        }
        this.stopObserving();
    },

    stopObserving: function () {
        if (this.onPointerMoveObs) {
            this.scene.onPointerObservable.remove(this.onPointerMoveObs);
            this.onPointerMoveObs = null;
        }
        if (this.onPointerDownObs) {
            this.scene.onPointerObservable.remove(this.onPointerDownObs);
            this.onPointerDownObs = null;
        }
    }
};
