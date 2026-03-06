
let engine, scene, camera, sun;
let terrain;
let resources = 0;

window.AresProtocol = {
    resources: 10000,
    power: 100,
    powerMax: 100,

    baseHealth: 100,
    baseMaxHealth: 100,
    solarArrays: 0,
    scrubbers: 0,
    extractors: 0,

    colonyO2: 500, // Starting Liters
    colonyWater: 500, // Starting Liters
    colonyFood: 500, // Starting KG
    popCapacity: 0,
    popCurrent: 0,
    greenhouses: 0,
    researchLevel: 0,

    init: async function (canvasId) {
        const canvas = document.getElementById(canvasId);
        engine = new BABYLON.Engine(canvas, true);
        scene = new BABYLON.Scene(engine);

        // Skybox - Clearer Mars atmosphere
        scene.clearColor = new BABYLON.Color3(0.7, 0.5, 0.45);

        // Fog for depth (reduced density for clarity)
        scene.fogMode = BABYLON.Scene.FOGMODE_EXP;
        scene.fogDensity = 0.0015;
        scene.fogColor = new BABYLON.Color3(0.7, 0.5, 0.45);

        camera = new BABYLON.ArcRotateCamera("camera", -Math.PI / 2, Math.PI / 3, 80, BABYLON.Vector3.Zero(), scene);
        camera.attachControl(canvas, true);
        camera.lowerRadiusLimit = 20;
        camera.upperRadiusLimit = 300;

        // Lighting Overhaul
        sun = new BABYLON.DirectionalLight("sun", new BABYLON.Vector3(-1, -2, -1), scene);
        sun.position = new BABYLON.Vector3(20, 40, 20);
        sun.intensity = 0.8;

        const ambient = new BABYLON.HemisphericLight("ambient", new BABYLON.Vector3(0, 1, 0), scene);
        ambient.intensity = 0.4;
        ambient.groundColor = new BABYLON.Color3(0.2, 0.1, 0.1);

        // Create Martian Surface
        terrain = BABYLON.MeshBuilder.CreateGroundFromHeightMap("mars_terrain",
            "https://assets.babylonjs.com/textures/heightMap.png", {
            width: 500,
            height: 500,
            subdivisions: 150,
            minHeight: 0,
            maxHeight: 20,
            onReady: (mesh) => {
                const terrainMat = new BABYLON.StandardMaterial("marsMat", scene);
                terrainMat.diffuseColor = new BABYLON.Color3(0.45, 0.25, 0.15); // Softer Rust
                terrainMat.specularColor = new BABYLON.Color3(0.05, 0.05, 0.05);
                mesh.material = terrainMat;
                mesh.receiveShadows = true;
            }
        }, scene);

        engine.runRenderLoop(() => {
            if (this.updatePower) this.updatePower();
            scene.render();
        });

        window.addEventListener("resize", () => {
            engine.resize();
        });

        console.log("Ares Protocol Engine Initialized.");

        await window.DroneManager.init(scene);
        window.ExpansionManager.init(scene);
        window.TurretManager.init(scene);
        window.EnemyManager.init(scene);
        window.RepairManager.init(scene);
    },

    addResources: function (amount) {
        this.resources += amount;
    },

    subtractResources: function (amount) {
        this.resources -= amount;
    },

    getResources: function () {
        return Math.floor(this.resources);
    },

    getPowerMax: function () {
        return this.powerMax;
    },

    getPower: function () {
        return Math.floor(this.power);
    },

    increasePowerMax: function (amount) {
        this.powerMax += amount;
    },

    takeDamage: function (amount, targetPosition) {
        // If targetPosition is provided, check for expansion buildings first
        if (targetPosition && window.ExpansionManager) {
            const building = window.ExpansionManager.getBuildingAt(targetPosition);
            if (building) {
                building.hp -= amount;
                if (building.hp <= 0) {
                    window.ExpansionManager.destroyBuilding(building);
                }
                return;
            }
        }

        // Default to HQ
        this.baseHealth = Math.max(0, this.baseHealth - amount);
        if (this.baseHealth <= 0) {
            console.error("COLONY COMMAND TERMINATED. MISSION FAILED.");
        }
    },

    getBaseHealth: function () {
        return Math.floor(this.baseHealth);
    },

    subtractPower: function (amount) {
        this.power -= amount;
        if (this.power < 0) this.power = 0;
    },

    updatePower: function () {
        const deltaTime = engine.getDeltaTime() / 1000;

        const multiplier = 1.0 + (this.researchLevel * 0.1);

        // Power: Regenerate 2kW every 5 seconds per solar array (0.4kW/s per array)
        const regenRate = this.solarArrays * 0.4 * multiplier;

        // Life Support Costs: Consume 1kW every 5 seconds per unit (0.2kW/s per unit)
        // Scrubber, Extractor, Greenhouse
        const costRate = (this.scrubbers + this.extractors + this.greenhouses) * 0.2;

        const netRate = regenRate - costRate;
        this.power = Math.min(this.powerMax, Math.max(0, this.power + (netRate * deltaTime)));

        // Settler Consumption: 1 Res, 1 Water, 1 O2, 1 Food per settler per minute (1/60 per sec)
        const consumptionRate = (this.popCurrent / 60) * deltaTime;

        // Resources Consumption
        this.resources = Math.max(0, this.resources - consumptionRate);

        // Oxygen Generation: +2 L/s per scrubber
        const o2Gen = this.scrubbers * 2 * multiplier;
        this.colonyO2 = Math.max(0, this.colonyO2 + (o2Gen * deltaTime) - consumptionRate);

        // Water Generation: +2 L/s per extractor
        const waterGen = this.extractors * 2 * multiplier;
        this.colonyWater = Math.max(0, this.colonyWater + (waterGen * deltaTime) - consumptionRate);

        // Food Generation: +2 KG/s per greenhouse
        const foodGen = this.greenhouses * 2 * multiplier;
        this.colonyFood = Math.max(0, this.colonyFood + (foodGen * deltaTime) - consumptionRate);

        // Settler Mortality: If O2, Water, or Food is gone, settlers die off (5 per second per missing resource)
        let deathCount = 0;
        if (this.colonyO2 <= 0) deathCount += 5;
        if (this.colonyWater <= 0) deathCount += 5;
        if (this.colonyFood <= 0) deathCount += 5;

        if (this.popCurrent > 0 && deathCount > 0) {
            this.popCurrent = Math.max(0, this.popCurrent - (deathCount * deltaTime));
        }
    },

    getColonyO2: function () {
        return Math.floor(this.colonyO2);
    },

    getColonyWater: function () {
        return Math.floor(this.colonyWater);
    },

    getColonyFood: function () {
        return Math.floor(this.colonyFood);
    },

    getPopCapacity: function () {
        return this.popCapacity;
    },

    getPopCurrent: function () {
        return this.popCurrent;
    },

    getResearchLevel: function () {
        return this.researchLevel;
    },

    upgradeResearch: function () {
        if (this.researchLevel >= 10) return false;

        const cost = (this.researchLevel + 1) * 1000;
        if (this.resources < cost) return false;

        this.resources -= cost;
        this.researchLevel++;
        console.log(`Research Level Up: ${this.researchLevel}. Multiplier: ${1.0 + (this.researchLevel * 0.1)}`);
        return true;
    },

    callTransport: async function () {
        if (this.popCapacity - this.popCurrent < 100) {
            console.log("Insufficient housing for new settlers. Construction required.");
            return false;
        }

        console.log("Odyssey Transport authorized for descent.");
        try {
            const response = await fetch('data/transport_ship.json');
            const data = await response.json();

            // Landing target near HQ
            const targetX = 30;
            const targetZ = 30;
            const groundHeight = this.getHeightAtCoordinates(targetX, targetZ);

            // Start high in the sky
            const ship = ModelLoader.loadProceduralModel(scene, data, [targetX, 150, targetZ]);

            let phase = 'DESCENT';
            let altitude = 150;
            let waitTimer = 0;

            const flightObs = scene.onBeforeRenderObservable.add(() => {
                const deltaTime = scene.getEngine().getDeltaTime() / 1000;

                if (phase === 'DESCENT') {
                    if (altitude > groundHeight + 0.2) {
                        altitude -= 1.0; // Faster descent
                        ship.position.y = altitude;
                    } else {
                        phase = 'DISEMBARK';
                        console.log("Odyssey has landed. Commencing disembarkation.");
                    }
                } else if (phase === 'DISEMBARK') {
                    waitTimer += deltaTime;
                    if (waitTimer >= 5) {
                        this.popCurrent += 100;
                        phase = 'ASCENT';
                        console.log("Disembarkation complete. Odyssey returning to orbit.");
                    }
                } else if (phase === 'ASCENT') {
                    if (altitude < 150) {
                        altitude += 0.8;
                        ship.position.y = altitude;
                    } else {
                        console.log("Odyssey clear of atmosphere.");
                        ship.dispose();
                        scene.onBeforeRenderObservable.remove(flightObs);
                    }
                }
            });

            return true;
        } catch (error) {
            console.error("Transport landing failed:", error);
            return false;
        }
    },

    getHeightAtCoordinates: function (x, z) {
        if (!terrain) return 0;
        return terrain.getHeightAtCoordinates(x, z) || 0;
    },

    establishCommandCenter: async function () {
        console.log("Establishing Command Center...");
        try {
            const response = await fetch('data/base_alpha.json');
            const data = await response.json();

            // Sample terrain height at center (0,0)
            const groundHeight = this.getHeightAtCoordinates(0, 0);

            // Offset the base slightly so it sits ON the terrain
            ModelLoader.loadProceduralModel(scene, data, [0, groundHeight + 0.1, 0]);

            // Spawn initial deposits and drones
            window.ResourceSystem.spawnDeposits(scene, 15);
            window.DroneManager.spawnDrones(scene, 4);
            window.RepairManager.spawnRepairBot();

            console.log(`Command Center Established at height ${groundHeight}`);
            return true;
        } catch (error) {
            console.error("Failed to establish Command Center:", error);
            return false;
        }
    }
};
