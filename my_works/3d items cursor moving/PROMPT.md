# Interactive 3D Object Collision Scene with Mouse Interaction

> Reference image: [reference.png](reference.png)

![Reference](reference.png)

Act as a senior creative frontend developer specializing in Three.js, WebGL, real-time physics, interactive experiences and Awwwards-quality websites.

Create a fully functional interactive 3D scene based on the attached reference image.

## 1. Main Concept

Create an immersive 3D scene filled with multiple floating 3D objects.

The objects should occupy the entire visible area of the section, creating a dense, visually engaging composition.

When the user moves the mouse through the scene, the cursor should physically interact with the objects, pushing them away, causing them to rotate, move and collide with neighbouring objects.

The interaction must produce realistic chain reactions using a real-time physics engine.

Do not simply animate objects individually based on their distance from the cursor. All objects must physically interact with each other.

## 2. Technology Stack

Use:

- Latest stable Three.js
- Rapier.js 3D physics engine
- Vanilla JavaScript
- HTML5
- SCSS
- Vite
- GSAP only where necessary for entrance animations
- lil-gui for optional development controls

Do not use React.

## 3. Visual Style

Closely follow the attached reference image.

Create a premium, minimal, industrial 3D composition featuring:

- Cross-shaped 3D mechanical objects.
- Cylindrical connectors.
- Rounded edges.
- Hollow cylindrical openings.
- Realistic surface materials.
- Smooth geometry.
- Physically accurate lighting.
- Natural contact shadows.
- Different object orientations.
- A dark olive-green background.

Use the following initial colour palette:

- Acid lime green: #C4F000
- Matte black: #111111
- Light grey: #D8D8D8
- Dark olive background: #24291C

Use approximately 40–60 objects with a balanced distribution of colours.

The scene should feel dense, with some objects partially cropped by the screen edges.

## 4. 3D Object Geometry

Create custom cross-shaped mechanical objects similar to the attached reference.

Each object should consist of:

- A central cylindrical body.
- Four perpendicular cylindrical extensions.
- Rounded or bevelled edges.
- Hollow openings at the ends.
- Smooth surface normals.

Avoid creating objects that look like basic intersecting boxes.

Create the geometry procedurally, or use suitable local GLB models if available.

Keep the rendering geometry and physics collider geometry separate.

Use compound cylindrical or convex colliders for accurate collision behaviour.

Allow me to replace the default geometry with my own GLB or GLTF models later.

## 5. Physics Simulation

Use Rapier.js to create a real-time rigid-body physics simulation.

Every object must have:

- An independent rigid body.
- Appropriate collision shapes.
- Mass.
- Angular velocity.
- Linear velocity.
- Friction.
- Restitution.
- Linear damping.
- Angular damping.

Objects must:

- Collide with each other.
- Transfer momentum naturally.
- Rotate after impact.
- React to surrounding objects.
- Gradually lose momentum.
- Never visibly pass through each other.

Use a fixed physics timestep with suitable substeps and continuous collision detection where necessary.

## 6. Cursor Interaction — Most Important Requirement

Create an invisible kinematic sphere collider that follows the mouse cursor inside the 3D scene.

Convert the 2D mouse coordinates into 3D world coordinates using raycasting and an interaction plane.

When the cursor moves:

- The invisible collider should move smoothly through the scene.
- Objects touching the collider should be physically pushed away.
- Nearby objects should collide with neighbouring objects.
- The collision should transfer momentum throughout the surrounding objects.
- Objects should rotate naturally after being hit.
- Faster cursor movement should create stronger reactions.
- Slower cursor movement should produce gentle displacement.

Use position-based kinematic rigid-body movement so the physics engine calculates realistic contact velocities.

For objects at different depths, use a configurable interaction depth or a bounded compound cursor collider so the interaction affects visible objects without disturbing the entire scene.

The cursor collider must remain completely invisible.

Do not show a sphere, glow, ripple, visible circle or cursor trail.

The interaction should feel like moving an invisible hand through a collection of floating physical objects.

## 7. Object Behaviour

Use a zero-gravity or very low-gravity environment.

When there is no cursor interaction:

- Objects should float gently.
- Maintain subtle rotation.
- Remain within the visible scene.
- Avoid excessive movement.
- Create a calm, premium visual experience.

After cursor interaction:

- Objects should gradually slow down.
- Gently redistribute themselves across the scene.
- Return towards their original spatial distribution using weak spring forces.
- Continue respecting physical collisions.

Do not directly reset object positions or teleport objects back into place.

Apply gentle forces to maintain the composition.

## 8. Invisible Scene Boundaries

Create invisible fixed physics walls around the scene:

- Left boundary.
- Right boundary.
- Top boundary.
- Bottom boundary.
- Front boundary.
- Back boundary.

These boundaries should prevent objects from escaping the visible area.

Objects must bounce naturally when they reach the boundaries.

Automatically update the boundaries when the browser is resized.

Use a slightly larger physics volume than the visible camera area so objects near the edges appear naturally cropped.

## 9. Camera and Composition

Use a perspective camera with a carefully controlled field of view.

The composition should:

- Fill the entire section.
- Have multiple layers of depth.
- Include foreground and background objects.
- Show realistic perspective.
- Avoid excessive empty spaces.
- Maintain a balanced distribution of objects.

Keep the camera stationary during mouse interaction.

Do not rotate the entire scene based on mouse movement.

The objects themselves must react physically.

Do not use OrbitControls in the production experience.

## 10. Lighting and Materials

Use physically based materials with MeshStandardMaterial or MeshPhysicalMaterial.

Create a premium studio lighting setup using:

- Ambient or hemisphere lighting.
- Large soft key light.
- Subtle fill light.
- Rim lighting.
- Environment reflections.
- Soft shadows.
- Ambient occlusion where performance allows.

Use realistic material variations:

### Lime Green Objects

- Smooth satin finish.
- Slightly reflective.
- Rich, vibrant colour.

### Black Objects

- Matte or semi-gloss finish.
- Subtle highlights.
- Visible surface depth.

### Light Grey Objects

- Soft ceramic or industrial plastic finish.
- Moderate roughness.
- Natural light reflections.

Avoid excessive bloom, neon lighting and unrealistic plastic shine.

## 11. Entrance Animation

When the section first becomes visible:

- Gradually introduce the objects into the scene.
- Use a subtle fade-in and scale transition.
- Allow the objects to settle naturally using physics.
- Start cursor interaction once the physics scene is ready.

Avoid spawning multiple objects in overlapping positions.

The initial composition should look intentionally arranged rather than completely random.

## 12. Configuration Settings

Create a central configuration object containing all important settings.

```javascript
const config = {
    objectCount: 50,

    colors: [
        '#C4F000',
        '#111111',
        '#D8D8D8'
    ],

    backgroundColor: '#24291C',

    objectScale: {
        min: 0.65,
        max: 1.15
    },

    physics: {
        gravity: { x: 0, y: 0, z: 0 },
        restitution: 0.35,
        friction: 0.4,
        linearDamping: 0.8,
        angularDamping: 0.9,
        mass: 1,
        fixedTimeStep: 1 / 60,
        maxSubsteps: 3
    },

    cursor: {
        radius: 1.1,
        smoothing: 0.15,
        interactionDepth: 2.5,
        maxSpeed: 15,
        forceMultiplier: 1.5,
        enabled: true,
        visible: false
    },

    floating: {
        enabled: true,
        force: 0.08,
        rotationForce: 0.03,
        returnStrength: 0.15
    },

    camera: {
        fov: 40,
        distance: 18
    },

    rendering: {
        maxPixelRatio: 1.75,
        shadows: true,
        antialias: true,
        ambientOcclusion: true
    },

    mobile: {
        enabled: true,
        objectCount: 25,
        maxPixelRatio: 1.5
    },

    debug: false
};
```

Treat these as starting values and adjust them according to the scene scale and physics behaviour.

## 13. HTML Integration

Create a reusable section structure:

```html
<section class="interactive-physics-section">
    <div class="physics-scene-container">
        <canvas class="physics-canvas"></canvas>
    </div>
</section>
```

The scene should support:

- Full-screen hero sections.
- Custom section heights.
- Background animations.
- Overlay headings and text.
- Multiple instances where practical.

The canvas should not interfere with buttons, links or navigation.

## 14. Optional Text Overlay

Allow HTML content to be positioned above the 3D scene.

For example:

```html
<div class="scene-content">
    <h2>Everything Moves.</h2>
    <p>Experience interaction in a new dimension.</p>
</div>
```

Keep the text overlay independent of the Three.js canvas.

Make the text overlay optional.

## 15. Mobile Interaction

Support touch interaction on mobile devices.

When the user touches and drags horizontally:

- Move the invisible physics collider.
- Push surrounding objects.
- Trigger realistic collisions.

Preserve normal vertical page scrolling.

Reduce the object count and rendering complexity on mobile devices.

Disable expensive post-processing on low-performance devices.

## 16. Performance Optimization

Target smooth 60 FPS on modern desktop devices.

Implement:

- Shared geometries.
- Shared materials.
- InstancedMesh where practical.
- Simplified compound physics colliders.
- Fixed timestep physics.
- Limited physics substeps.
- Adaptive pixel ratio.
- ResizeObserver.
- IntersectionObserver.
- Proper resource disposal.
- WebGL fallback.
- Reduced-motion accessibility support.

Pause physics and rendering when the section is outside the viewport.

Avoid creating new vectors, matrices or geometry objects inside the animation loop.

## 17. Debug Panel

Create an optional lil-gui control panel with adjustable settings for:

- Object count.
- Object size.
- Cursor radius.
- Cursor interaction strength.
- Gravity.
- Friction.
- Restitution.
- Linear damping.
- Angular damping.
- Floating strength.
- Return force.
- Camera distance.
- Lighting intensity.
- Background colour.

Include a toggle to display physics colliders during development.

Include a reset scene button.

Disable all debug controls in production by default.

## 18. Reusable JavaScript Architecture

Create a reusable JavaScript class called InteractivePhysicsScene.

Include methods for:

- Initializing Three.js.
- Initializing Rapier physics.
- Creating objects.
- Creating collision bodies.
- Creating invisible boundaries.
- Creating the cursor collider.
- Handling pointer events.
- Updating cursor position.
- Updating physics.
- Synchronizing mesh transformations.
- Resizing the scene.
- Pausing and resuming.
- Resetting the scene.
- Destroying the scene.

Support loading external GLB models through configurable options.

## 19. Project Structure

Create the following project files:

```text
interactive-physics-scene/
├── index.html
├── package.json
├── vite.config.js
├── assets/
│   ├── models/
│   ├── textures/
│   ├── scss/
│   │   └── style.scss
│   └── js/
│       ├── main.js
│       ├── config.js
│       ├── interactive-physics-scene.js
│       ├── physics-world.js
│       ├── object-factory.js
│       └── cursor-interaction.js
└── README.md
```

## 20. Final Requirements

Create the complete working project, not just an explanation or pseudocode.

Install the required dependencies and run the development server.

Check for:

- Console errors.
- Physics instability.
- Incorrect collision shapes.
- Objects escaping the boundaries.
- Objects passing through each other.
- Cursor interaction accuracy.
- Responsive behaviour.
- Performance issues.

The final result must closely resemble the attached reference image.

The most important requirement is realistic physical interaction between objects. When the cursor pushes one object, that object should collide with others and create a natural chain reaction.

The scene must feel like a collection of real physical objects floating in a confined 3D space, not a conventional particle animation.
