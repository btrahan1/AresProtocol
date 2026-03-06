
window.EnemyManager = {
    scene: null,
    enemies: [],
    spawnTimer: 0,
    spawnInterval: 60, // 60 seconds

    init: function (scene) {
        this.scene = scene;
        console.log("Enemy Manager Initialized.");
        this.spawnTimer = 50; // Spawn first enemy sooner for testing (after 10s)

        this.scene.onBeforeRenderObservable.add(() => {
            this.update();
        });
    },

    spawnEnemy: async function () {
        // Spawn far away from center (at 150-200 units distance)
        const angle = Math.random() * Math.PI * 2;
        const dist = 180;
        const x = Math.cos(angle) * dist;
        const z = Math.sin(angle) * dist;
        const y = window.AresProtocol.getHeightAtCoordinates(x, z);

        try {
            const response = await fetch('data/rust_crawler.json');
            const data = await response.json();

            const worm = window.ModelLoader.loadProceduralModel(this.scene, data, [x, y + 0.5, z]);

            // Health Bar (Background)
            const hbBg = BABYLON.MeshBuilder.CreatePlane("hbBg", { width: 3, height: 0.3 }, this.scene);
            hbBg.parent = worm;
            hbBg.position.y = 3;
            hbBg.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
            const bgMat = new BABYLON.StandardMaterial("bgMat", this.scene);
            bgMat.diffuseColor = BABYLON.Color3.Black();
            hbBg.material = bgMat;

            // Health Bar (Foreground)
            const hbFg = BABYLON.MeshBuilder.CreatePlane("hbFg", { width: 3, height: 0.3 }, this.scene);
            hbFg.parent = worm;
            hbFg.position.y = 3;
            hbFg.position.z = -0.01;
            hbFg.billboardMode = BABYLON.Mesh.BILLBOARDMODE_ALL;
            const fgMat = new BABYLON.StandardMaterial("fgMat", this.scene);
            fgMat.diffuseColor = BABYLON.Color3.Green();
            hbFg.material = fgMat;

            this.enemies.push({
                mesh: worm,
                healthBar: hbFg,
                hp: 10,
                maxHp: 10,
                attackTimer: 0,
                state: 'MARCHING'
            });

            console.log("Seismic signature detected: Rust-Crawler Worm inbound!");
        } catch (err) {
            console.error("Failed to spawn Rust-Crawler:", err);
        }
    },

    update: function () {
        const deltaTime = this.scene.getEngine().getDeltaTime() / 1000;
        const pop = window.AresProtocol.getPopCurrent();

        // Spawning: 1 enemy base count + 1 per 100 settlers
        this.spawnTimer += deltaTime;
        if (this.spawnTimer >= this.spawnInterval) {
            this.spawnTimer = 0;

            const countToSpawn = Math.floor(pop / 100) + 1;
            console.log(`Seismic activity detected! ${countToSpawn} hostiles incoming.`);

            for (let i = 0; i < countToSpawn; i++) {
                this.spawnEnemy();
            }
        }

        // AI Logic
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const enemy = this.enemies[i];

            // Target Selection: Find nearest building
            let targetMesh = null; // null means Base HQ
            let minDistance = BABYLON.Vector3.Distance(enemy.mesh.position, new BABYLON.Vector3(0, 0, 0));
            let targetPos = new BABYLON.Vector3(0, 0, 0);

            if (window.ExpansionManager && window.ExpansionManager.buildings) {
                window.ExpansionManager.buildings.forEach(b => {
                    const d = BABYLON.Vector3.Distance(enemy.mesh.position, b.mesh.position);
                    if (d < minDistance) {
                        minDistance = d;
                        targetMesh = b.mesh;
                        targetPos = b.mesh.position.clone();
                    }
                });
            }

            if (minDistance > 8) {
                // Marching toward target
                const dir = targetPos.subtract(enemy.mesh.position);
                dir.y = 0;
                dir.normalize();

                enemy.mesh.position.x += dir.x * 2 * deltaTime;
                enemy.mesh.position.z += dir.z * 2 * deltaTime;
                enemy.mesh.position.y = window.AresProtocol.getHeightAtCoordinates(enemy.mesh.position.x, enemy.mesh.position.z) + 0.5;

                // Rotate to face target
                enemy.mesh.lookAt(new BABYLON.Vector3(targetPos.x, enemy.mesh.position.y, targetPos.z));
            } else {
                // Attacking nearest target
                enemy.attackTimer += deltaTime;
                if (enemy.attackTimer >= 5) {
                    enemy.attackTimer = 0;
                    window.AresProtocol.takeDamage(1, targetPos);
                }
            }

            // Death Logic
            if (enemy.hp <= 0) {
                this.explode(enemy.mesh.position.clone());
                enemy.mesh.dispose();
                this.enemies.splice(i, 1);
            }
        }
    },

    explode: function (pos) {
        // Simple scaling explosion effect
        const explosion = BABYLON.MeshBuilder.CreateSphere("explosion", { diameter: 1 }, this.scene);
        explosion.position = pos;
        const mat = new BABYLON.StandardMaterial("expMat", this.scene);
        mat.emissiveColor = new BABYLON.Color3(1, 0.5, 0);
        explosion.material = mat;

        let scale = 1;
        const obs = this.scene.onBeforeRenderObservable.add(() => {
            scale += 0.2;
            explosion.scaling = new BABYLON.Vector3(scale, scale, scale);
            mat.alpha -= 0.05;
            if (mat.alpha <= 0) {
                explosion.dispose();
                this.scene.onBeforeRenderObservable.remove(obs);
            }
        });
    },

    takeDamage: function (enemyMesh, amount) {
        const enemy = this.enemies.find(e => e.mesh === enemyMesh);
        if (enemy) {
            enemy.hp -= amount;
            // Update Health Bar
            const healthPct = Math.max(0, enemy.hp / enemy.maxHp);
            enemy.healthBar.scaling.x = healthPct;
            // Shift HP bar so it shrinks from one side
            enemy.healthBar.position.x = (1 - healthPct) * -1;

            if (healthPct < 0.3) enemy.healthBar.material.diffuseColor = BABYLON.Color3.Red();
            else if (healthPct < 0.6) enemy.healthBar.material.diffuseColor = BABYLON.Color3.Yellow();
        }
    }
};
