
window.TurretManager = {
    scene: null,
    turrets: [],

    init: function (scene) {
        this.scene = scene;
        console.log("Turret Manager Initialized.");

        this.scene.onBeforeRenderObservable.add(() => {
            this.update();
        });
    },

    addTurret: function (turretRoot) {
        // Find the swivel joint for rotation
        let swivelJoint = null;
        turretRoot.getChildMeshes().forEach(m => {
            if (m.name.includes("swivel_joint")) {
                swivelJoint = m;
            }
        });

        this.turrets.push({
            root: turretRoot,
            swivel: swivelJoint,
            state: 'SCANNING',
            scanAngle: 0,
            scanSpeed: 0.01
        });

        console.log("Turret added to defense network.");
    },

    update: function () {
        this.turrets.forEach(t => {
            const nearestEnemy = this.findNearestEnemy(t.root.position);

            if (nearestEnemy && BABYLON.Vector3.Distance(t.root.position, nearestEnemy.mesh.position) < 80) {
                t.state = 'COMBAT';
                t.target = nearestEnemy;

                // Track target
                if (t.swivel) {
                    t.swivel.lookAt(nearestEnemy.mesh.position);
                    t.swivel.rotation.x = 0; // Keep horizontal relative to swivel
                }

                // Firing logic
                const deltaTime = this.scene.getEngine().getDeltaTime() / 1000;
                t.fireTimer = (t.fireTimer || 0) + deltaTime;
                if (t.fireTimer >= 3) {
                    t.fireTimer = 0;
                    this.fireTurret(t);
                }
            } else {
                t.state = 'SCANNING';
                t.target = null;
                if (t.swivel) {
                    t.scanAngle += t.scanSpeed;
                    t.swivel.rotation.y = Math.sin(t.scanAngle) * 0.8;
                }
            }
        });
    },

    findNearestEnemy: function (pos) {
        let nearest = null;
        let minDist = Infinity;
        if (!window.EnemyManager || !window.EnemyManager.enemies) return null;

        window.EnemyManager.enemies.forEach(e => {
            const dist = BABYLON.Vector3.Distance(pos, e.mesh.position);
            if (dist < minDist) {
                minDist = dist;
                nearest = e;
            }
        });
        return nearest;
    },

    fireTurret: function (turret) {
        if (!turret.target) return;

        // Power check
        if (window.AresProtocol.getPower() < 1) {
            console.log("Sentinel offline: Insufficient Power!");
            return;
        }

        window.AresProtocol.subtractPower(1);
        console.log("Sentinel engaging hostile! Power consumed.");

        // Visual tracer line
        const points = [
            turret.root.position.clone().add(new BABYLON.Vector3(0, 2, 0)),
            turret.target.mesh.position
        ];
        const tracer = BABYLON.MeshBuilder.CreateLines("tracer", { points: points }, this.scene);
        tracer.color = new BABYLON.Color3(1, 0.5, 0); // Orange tracer

        // Damage target
        window.EnemyManager.takeDamage(turret.target.mesh, 1);

        // Fade out tracer
        setTimeout(() => tracer.dispose(), 300);
    }
};
