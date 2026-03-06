
window.RepairManager = {
    scene: null,
    botMesh: null,
    targetBuilding: null,
    repairTimer: 0,
    moveSpeed: 0.1,

    init: function (scene) {
        this.scene = scene;
        console.log("Repair Manager Initialized.");
    },

    spawnRepairBot: async function () {
        console.log("Deploying Fixer Repair Bot...");
        try {
            const response = await fetch('data/repair_bot.json');
            const data = await response.json();

            // Spawn near HQ (0,0,0)
            const groundHeight = window.AresProtocol.getHeightAtCoordinates(5, 5);
            this.botMesh = window.ModelLoader.loadProceduralModel(this.scene, data, [5, groundHeight + 0.1, 5]);
            this.botMesh.isPickable = false;

            // Tag it so enemies ignore it
            this.botMesh.name = "REPAIR_BOT";

            // Add update loop to the bot
            this.scene.onBeforeRenderObservable.add(() => {
                this.update();
            });

            console.log("Fixer Repair Bot synchronized with colony grid.");
        } catch (error) {
            console.error("Failed to deploy Repair Bot:", error);
        }
    },

    update: function () {
        if (!this.botMesh) return;

        const deltaTime = this.scene.getEngine().getDeltaTime() / 1000;

        if (!this.targetBuilding) {
            this.findNewTarget();
        }

        if (this.targetBuilding) {
            this.processRepair(deltaTime);
        } else {
            this.idleBehavior(deltaTime);
        }
    },

    findNewTarget: function () {
        // Priority 1: HQ
        if (window.AresProtocol.baseHealth < window.AresProtocol.baseMaxHealth) {
            this.targetBuilding = {
                type: 'HQ',
                mesh: { position: new BABYLON.Vector3(0, 0, 0) }, // HQ center
                getHp: () => window.AresProtocol.baseHealth,
                getMaxHp: () => window.AresProtocol.baseMaxHealth,
                applyRepair: (amt) => { window.AresProtocol.baseHealth = Math.min(window.AresProtocol.baseMaxHealth, window.AresProtocol.baseHealth + amt); }
            };
            return;
        }

        // Priority 2: Expansion Buildings
        if (window.ExpansionManager && window.ExpansionManager.buildings.length > 0) {
            const damaged = window.ExpansionManager.buildings.find(b => b.hp < b.maxHp);
            if (damaged) {
                this.targetBuilding = {
                    type: 'MODULE',
                    mesh: damaged.mesh,
                    getHp: () => damaged.hp,
                    getMaxHp: () => damaged.maxHp,
                    applyRepair: (amt) => { damaged.hp = Math.min(damaged.maxHp, damaged.hp + amt); }
                };
            }
        }
    },

    processRepair: function (deltaTime) {
        const dist = BABYLON.Vector3.Distance(this.botMesh.position, this.targetBuilding.mesh.position);

        if (dist > 3) {
            // Move to target
            const direction = this.targetBuilding.mesh.position.subtract(this.botMesh.position).normalize();
            this.botMesh.position.addInPlace(direction.scale(this.moveSpeed));

            // Adjust height to terrain
            this.botMesh.position.y = window.AresProtocol.getHeightAtCoordinates(this.botMesh.position.x, this.botMesh.position.z) + 0.1;

            // Look at target
            this.botMesh.lookAt(this.targetBuilding.mesh.position);
        } else {
            // Perform repair
            this.repairTimer += deltaTime;
            if (this.repairTimer >= 10) {
                this.repairTimer = 0;
                this.executeRepairStep();
            }
        }

        // Target reached max HP? Release target
        if (this.targetBuilding.getHp() >= this.targetBuilding.getMaxHp()) {
            this.targetBuilding = null;
        }
    },

    executeRepairStep: function () {
        const costRes = 10;
        const costPower = 1;

        if (window.AresProtocol.resources >= costRes && window.AresProtocol.power >= costPower) {
            window.AresProtocol.subtractResources(costRes);
            window.AresProtocol.subtractPower(costPower);
            this.targetBuilding.applyRepair(1);
            console.log(`Fixer: Structural integrity restored to ${this.targetBuilding.type}.`);
        } else {
            console.warn("Fixer: Insufficient resources/power for maintenance.");
        }
    },

    idleBehavior: function (deltaTime) {
        // Just rotate slowly or stay put
        this.botMesh.rotate(BABYLON.Axis.Y, 0.01);
    }
};
