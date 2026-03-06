
window.ModelLoader = {
    loadProceduralModel: function (scene, data, position = [0, 0, 0]) {
        const root = new BABYLON.TransformNode(data.Name || "procedural_model", scene);
        root.position = new BABYLON.Vector3(position[0], position[1], position[2]);

        const meshMap = {};
        const materials = {};

        data.Parts.forEach(part => {
            let mesh;
            const options = {};

            switch (part.Shape) {
                case "Box":
                    options.width = part.Scale[0];
                    options.height = part.Scale[1];
                    options.depth = part.Scale[2];
                    mesh = BABYLON.MeshBuilder.CreateBox(part.Id, options, scene);
                    break;
                case "Cylinder":
                    options.diameterTop = part.Scale[0];
                    options.diameterBottom = part.Scale[0];
                    options.height = part.Scale[1];
                    mesh = BABYLON.MeshBuilder.CreateCylinder(part.Id, options, scene);
                    break;
                case "Sphere":
                    options.diameterX = part.Scale[0];
                    options.diameterY = part.Scale[1];
                    options.diameterZ = part.Scale[2];
                    mesh = BABYLON.MeshBuilder.CreateSphere(part.Id, options, scene);
                    break;
                case "Capsule":
                    options.radius = part.Scale[0] / 2;
                    options.height = part.Scale[1];
                    mesh = BABYLON.MeshBuilder.CreateCapsule(part.Id, options, scene);
                    break;
                case "Torus":
                    options.diameter = part.Scale[0];
                    options.thickness = part.Scale[1];
                    mesh = BABYLON.MeshBuilder.CreateTorus(part.Id, options, scene);
                    break;
                case "Cone":
                    options.diameterTop = 0;
                    options.diameterBottom = part.Scale[0];
                    options.height = part.Scale[1];
                    mesh = BABYLON.MeshBuilder.CreateCylinder(part.Id, options, scene);
                    break;
            }

            if (mesh) {
                meshMap[part.Id] = mesh;
                mesh.position = new BABYLON.Vector3(part.Position[0], part.Position[1], part.Position[2]);
                mesh.rotation = new BABYLON.Vector3(
                    BABYLON.Tools.ToRadians(part.Rotation[0]),
                    BABYLON.Tools.ToRadians(part.Rotation[1]),
                    BABYLON.Tools.ToRadians(part.Rotation[2])
                );

                // Material Setup
                const matKey = part.ColorHex + "_" + (part.Material || "Standard");
                if (!materials[matKey]) {
                    const mat = new BABYLON.StandardMaterial(matKey, scene);
                    mat.diffuseColor = BABYLON.Color3.FromHexString(part.ColorHex);
                    if (part.Material === "Glow") {
                        mat.emissiveColor = mat.diffuseColor;
                    }
                    materials[matKey] = mat;
                }
                mesh.material = materials[matKey];
            }
        });

        // Set Up Hierarchy
        data.Parts.forEach(part => {
            const mesh = meshMap[part.Id];
            if (mesh) {
                if (part.ParentId && meshMap[part.ParentId]) {
                    mesh.parent = meshMap[part.ParentId];
                } else {
                    mesh.parent = root;
                }
            }
        });

        // Simple Animation/Timeline handler could be added here

        return root;
    }
};
