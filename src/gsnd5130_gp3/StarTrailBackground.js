import React, {useEffect, useRef} from 'react';

const ORBIT_FLATTENING = 0.62;
const ORBIT_TILT = -0.3;
const INNER_ANGULAR_SPEED = 0.22;
const ANGULAR_SPEED_FALLOFF = 0.8;
const EXPOSURE_SECONDS = 8;
const MAX_TRAIL_ANGLE = 1.6;
const TRAIL_ALPHAS = [0.08, 0.2, 0.38, 0.6, 0.85];
const TRAIL_WIDTHS = [1, 1.8];
const THICK_TRAIL_PROBABILITY = 0.12;
const AREA_PER_STAR = 1800;
const MIN_STAR_COUNT = 120;
const MAX_STAR_COUNT_FINE_POINTER = 700;
const MAX_STAR_COUNT_COARSE_POINTER = 300;
const FULL_CIRCLE = Math.PI * 2;

function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
}

function computeOrbitRadiusCoveringViewport(width, height, tiltCos, tiltSin) {
    let maxRadius = 0;
    for (const [offsetX, offsetY] of [[-width / 2, -height / 2], [width / 2, -height / 2]]) {
        const alongMajorAxis = offsetX * tiltCos + offsetY * tiltSin;
        const alongMinorAxis = (offsetY * tiltCos - offsetX * tiltSin) / ORBIT_FLATTENING;
        maxRadius = Math.max(maxRadius, Math.hypot(alongMajorAxis, alongMinorAxis));
    }
    return maxRadius;
}

function createScene(width, height, coarsePointer) {
    const tiltCos = Math.cos(ORBIT_TILT);
    const tiltSin = Math.sin(ORBIT_TILT);
    const innerRadius = Math.max(28, 0.07 * Math.min(width, height));
    const outerRadius = computeOrbitRadiusCoveringViewport(width, height, tiltCos, tiltSin);
    const maxStarCount = coarsePointer ? MAX_STAR_COUNT_COARSE_POINTER : MAX_STAR_COUNT_FINE_POINTER;
    const orbitArea = Math.PI * outerRadius * outerRadius * ORBIT_FLATTENING;
    const starCount = Math.round(clamp(orbitArea / AREA_PER_STAR, MIN_STAR_COUNT, maxStarCount));
    const stars = Array.from({length: starCount}, () => {
        const radius = innerRadius + (outerRadius - innerRadius) * Math.pow(Math.random(), 0.7);
        const angularSpeed = INNER_ANGULAR_SPEED * Math.pow(innerRadius / radius, ANGULAR_SPEED_FALLOFF);
        return {
            radius,
            minorRadius: radius * ORBIT_FLATTENING,
            startAngle: Math.random() * FULL_CIRCLE,
            angularSpeed,
            trailAngle: Math.min(MAX_TRAIL_ANGLE, angularSpeed * EXPOSURE_SECONDS * (0.5 + Math.random())),
            widthIndex: Math.random() < THICK_TRAIL_PROBABILITY ? 1 : 0,
        };
    });
    return {
        width,
        height,
        centerX: width / 2,
        centerY: height / 2,
        tiltCos,
        tiltSin,
        stars,
    };
}

function drawTrails(context, scene, timeSeconds) {
    const {centerX, centerY, tiltCos, tiltSin} = scene;
    const segmentCount = TRAIL_ALPHAS.length;
    const paths = TRAIL_WIDTHS.map(() => TRAIL_ALPHAS.map(() => new Path2D()));
    for (const star of scene.stars) {
        const headAngle = (star.startAngle + star.angularSpeed * timeSeconds) % FULL_CIRCLE;
        const segmentAngle = star.trailAngle / segmentCount;
        for (let segmentIndex = 0; segmentIndex < segmentCount; segmentIndex++) {
            const fromAngle = headAngle - star.trailAngle + segmentAngle * segmentIndex;
            const majorOffset = star.radius * Math.cos(fromAngle);
            const minorOffset = star.minorRadius * Math.sin(fromAngle);
            const path = paths[star.widthIndex][segmentIndex];
            path.moveTo(
                centerX + majorOffset * tiltCos - minorOffset * tiltSin,
                centerY + majorOffset * tiltSin + minorOffset * tiltCos,
            );
            path.ellipse(centerX, centerY, star.radius, star.minorRadius, ORBIT_TILT, fromAngle, fromAngle + segmentAngle);
        }
    }
    paths.forEach((segmentPaths, widthIndex) => {
        context.lineWidth = TRAIL_WIDTHS[widthIndex];
        segmentPaths.forEach((path, segmentIndex) => {
            context.strokeStyle = `rgba(225, 233, 255, ${TRAIL_ALPHAS[segmentIndex]})`;
            context.stroke(path);
        });
    });
}

function drawScene(context, scene, timeSeconds) {
    context.clearRect(0, 0, scene.width, scene.height);
    drawTrails(context, scene, timeSeconds);
}

export default function StarTrailBackground() {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas.getContext('2d');
        const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const pixelRatio = Math.min(window.devicePixelRatio || 1, coarsePointer ? 1.5 : 2);
        const minFrameInterval = 1000 / (coarsePointer ? 30 : 60) - 1;
        let scene = null;
        let animationFrameId = 0;
        let lastFrameTime = -Infinity;

        function resize() {
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            if (scene && scene.width === width && scene.height === height) {
                return;
            }
            canvas.width = Math.round(width * pixelRatio);
            canvas.height = Math.round(height * pixelRatio);
            context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            scene = createScene(width, height, coarsePointer);
            drawScene(context, scene, performance.now() / 1000);
        }

        function animate(frameTime) {
            animationFrameId = requestAnimationFrame(animate);
            if (frameTime - lastFrameTime < minFrameInterval) {
                return;
            }
            lastFrameTime = frameTime;
            drawScene(context, scene, frameTime / 1000);
        }

        resize();
        const resizeObserver = new ResizeObserver(resize);
        resizeObserver.observe(canvas);
        if (!reducedMotion) {
            animationFrameId = requestAnimationFrame(animate);
        }
        return () => {
            resizeObserver.disconnect();
            cancelAnimationFrame(animationFrameId);
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            aria-hidden="true"
            style={{position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block', pointerEvents: 'none'}}
        />
    );
}
