
window.DroneManager = {
    drones: [],
    droneModelData: null,
    basePos: new BABYLON.Vector3(0, 0, 0),

    init: async function (scene) {
        const response = await fetch('data/rover_mark_v.json');
        this.droneModelData = await response.json();
    },

    spawnDrones: function (scene, count = 3, startPos = null) {
        for (let i = 0; i < count; i++) {
            const spawnX = startPos ? startPos.x : (Math.random() - 0.5) * 5;
            const spawnZ = startPos ? startPos.z : (Math.random() - 0.5) * 5;
            const droneRoot = window.ModelLoader.loadProceduralModel(scene, this.droneModelData, [
                spawnX,
                0,
                spawnZ
            ]);

            // Scaledown the rover slightly for the scene
            droneRoot.scaling = new BABYLON.Vector3(0.5, 0.5, 0.5);

            this.drones.push({
                node: droneRoot,
                state: 'IDLE',
                targetDeposit: null,
                cargo: 0,
                maxCargo: 50,
                speed: 0.15
            });
        }

        scene.onBeforeRenderObservable.add(() => {
            this.updateDrones();
        });
    },

    updateDrones: function () {
        this.drones.forEach(drone => {
            const pos = drone.node.position;

            switch (drone.state) {
                case 'IDLE':
                    const deposit = window.ResourceSystem.getNearestDeposit(pos.x, pos.z);
                    if (deposit) {
                        drone.targetDeposit = deposit;
                        // Claim the cargo capacity we intend to fill
                        const claimAmount = Math.min(drone.maxCargo - drone.cargo, deposit.amount - deposit.claimed);
                        drone.reservedAmount = claimAmount;
                        deposit.claimed += claimAmount;

                        drone.state = 'MINING_MOVE';
                    }
                    break;

                case 'MINING_MOVE':
                    // Check if node was exhausted or over-claimed by others mid-flight
                    if (drone.targetDeposit.isRegenerating || (drone.targetDeposit.amount <= 0 && drone.reservedAmount <= 0)) {
                        // Release any claim and find another
                        drone.targetDeposit.claimed -= drone.reservedAmount;
                        drone.reservedAmount = 0;
                        drone.state = 'IDLE';
                        return;
                    }

                    this.moveTo(drone, drone.targetDeposit.x, drone.targetDeposit.z);
                    const distToDeposit = Math.sqrt(Math.pow(pos.x - drone.targetDeposit.x, 2) + Math.pow(pos.z - drone.targetDeposit.z, 2));
                    if (distToDeposit < 2) {
                        drone.state = 'MINING';
                        drone.lastActionTime = Date.now();
                    }
                    break;

                case 'MINING':
                    if (Date.now() - drone.lastActionTime > 1000) {
                        const amount = Math.min(10, drone.targetDeposit.amount, drone.maxCargo - drone.cargo);
                        drone.cargo += amount;
                        drone.targetDeposit.amount -= amount;

                        // Release from reservation as we physically take it
                        const releaseFromReserved = Math.min(amount, drone.reservedAmount);
                        drone.targetDeposit.claimed -= releaseFromReserved;
                        drone.reservedAmount -= releaseFromReserved;

                        drone.lastActionTime = Date.now();

                        if (drone.cargo >= drone.maxCargo || drone.targetDeposit.amount <= 0) {
                            // Clear any stray reservations (e.g. if node died)
                            if (drone.targetDeposit) drone.targetDeposit.claimed -= drone.reservedAmount;
                            drone.reservedAmount = 0;
                            drone.state = 'RETURN_MOVE';
                        }
                    }
                    break;

                case 'RETURN_MOVE':
                    this.moveTo(drone, this.basePos.x, this.basePos.z);
                    const distToBase = Math.sqrt(Math.pow(pos.x - this.basePos.x, 2) + Math.pow(pos.z - this.basePos.z, 2));
                    if (distToBase < 3) {
                        drone.state = 'DOCKING';
                        drone.lastActionTime = Date.now();
                    }
                    break;

                case 'DOCKING':
                    if (Date.now() - drone.lastActionTime > 2000) {
                        // Deposit resources to global pool
                        if (window.AresProtocol.addResources) {
                            window.AresProtocol.addResources(drone.cargo);
                        }
                        drone.cargo = 0;
                        drone.state = 'IDLE';
                    }
                    break;
            }
        });
    },

    moveTo: function (drone, tx, tz) {
        const pos = drone.node.position;
        const dx = tx - pos.x;
        const dz = tz - pos.z;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (dist > 0.1) {
            pos.x += (dx / dist) * drone.speed;
            pos.z += (dz / dist) * drone.speed;

            // Align rotation to movement
            const angle = Math.atan2(dx, dz);
            drone.node.rotation.y = angle;

            // Stick to terrain
            pos.y = window.AresProtocol.getHeightAtCoordinates(pos.x, pos.z) + 0.1;
        }
    }
};
