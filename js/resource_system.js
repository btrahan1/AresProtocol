
window.ResourceSystem = {
    deposits: [],

    spawnDeposits: function (scene, count = 10) {
        console.log(`Spawning ${count} resource deposits...`);
        for (let i = 0; i < count; i++) {
            const x = (Math.random() - 0.5) * 400;
            const z = (Math.random() - 0.5) * 400;

            // Get terrain height
            const y = window.AresProtocol.getHeightAtCoordinates(x, z);

            const deposit = BABYLON.MeshBuilder.CreateSphere(`deposit_${i}`, {
                diameter: 2 + Math.random() * 2
            }, scene);

            deposit.position = new BABYLON.Vector3(x, y + 0.5, z);

            const mat = new BABYLON.StandardMaterial(`depositMat_${i}`, scene);
            mat.diffuseColor = new BABYLON.Color3(0.1, 0.4, 0.8); // Blue Iron Dust
            mat.emissiveColor = new BABYLON.Color3(0.05, 0.1, 0.2);
            deposit.material = mat;

            this.deposits.push({
                mesh: deposit,
                material: mat,
                id: i,
                amount: 500,
                maxAmount: 500,
                claimed: 0,
                isRegenerating: false,
                x: x,
                z: z
            });
        }

        scene.onBeforeRenderObservable.add(() => {
            this.update(scene);
        });
    },

    update: function (scene) {
        const deltaTime = scene.getEngine().getDeltaTime() / 100;

        this.deposits.forEach(d => {
            if (d.amount <= 0 && !d.isRegenerating) {
                d.isRegenerating = true;
                d.material.diffuseColor = new BABYLON.Color3(0.8, 0.1, 0.1); // Turn Red
                d.material.emissiveColor = new BABYLON.Color3(0.2, 0.05, 0.05);
            }

            if (d.isRegenerating) {
                d.amount += 1 * deltaTime; // Regenerate 1 per second
                if (d.amount >= d.maxAmount) {
                    d.amount = d.maxAmount;
                    d.isRegenerating = false;
                    d.claimed = 0; // Reset claimed on fresh node
                    d.material.diffuseColor = new BABYLON.Color3(0.1, 0.4, 0.8); // Turn Blue
                    d.material.emissiveColor = new BABYLON.Color3(0.05, 0.1, 0.2);
                }
            }
        });
    },

    getNearestDeposit: function (x, z) {
        let nearest = null;
        let minDist = Infinity;

        this.deposits.forEach(d => {
            // Only target nodes that are NOT currently regenerating and have unclaimed resources
            if (!d.isRegenerating && (d.amount - d.claimed) > 0) {
                const dist = Math.sqrt(Math.pow(d.x - x, 2) + Math.pow(d.z - z, 2));
                if (dist < minDist) {
                    minDist = dist;
                    nearest = d;
                }
            }
        });

        return nearest;
    }
};
