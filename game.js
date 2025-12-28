// ============================================================================
// FRUIT MERGE - Drop & Combine Puzzle
// ============================================================================

const { Engine, Render, Runner, Bodies, Body, Events, Composite, World } = Matter;

// Fruit Configuration - 15 tiers with bright cartoony colors
const FRUITS = [
    { name: 'Cherry', radius: 20, color: '#FF1744', points: 1 },
    { name: 'Blueberry', radius: 25, color: '#2979FF', points: 3 },
    { name: 'Grape', radius: 30, color: '#D500F9', points: 6 },
    { name: 'Strawberry', radius: 35, color: '#FF5252', points: 10 },
    { name: 'Lemon', radius: 42, color: '#FFD600', points: 15 },
    { name: 'Orange', radius: 50, color: '#FF6D00', points: 21 },
    { name: 'Peach', radius: 58, color: '#FFAB91', points: 28 },
    { name: 'Apple', radius: 66, color: '#FF1744', points: 36 },
    { name: 'Pear', radius: 74, color: '#76FF03', points: 45 },
    { name: 'Mango', radius: 82, color: '#FFEA00', points: 55 },
    { name: 'Pineapple', radius: 90, color: '#FFD740', points: 66 },
    { name: 'Coconut', radius: 98, color: '#8D6E63', points: 78 },
    { name: 'Melon', radius: 106, color: '#00E676', points: 91 },
    { name: 'Pumpkin', radius: 114, color: '#FF6E40', points: 105 },
    { name: 'Watermelon', radius: 122, color: '#FF4081', points: 120 }
];

const CONFIG = {
    width: 600,
    height: 800,
    containerWidth: 500,
    containerHeight: 600,
    containerX: 50,
    containerY: 150,
    dropLineY: 170,
    warningLineY: 220,
    dropCooldown: 30, // frames
    gameOverDelay: 180, // 3 seconds at 60fps
    maxStartFruitIndex: 4, // Only spawn first 5 fruits at start
    comboMessages: ['Nice!', 'Great!', 'Amazing!', 'Incredible!', 'LEGENDARY!'],
    particleCount: 15
};

class FruitMergeGame {
    constructor() {
        this.canvas = document.getElementById('gameCanvas');
        this.ctx = this.canvas.getContext('2d');
        
        // Initialize Matter.js with better collision detection
        this.engine = Engine.create({
            gravity: { x: 0, y: 1 },
            enableSleeping: false
        });
        
        // Softer physics settings
        this.engine.world.gravity.y = 0.8;
        
        // Better collision detection for reliable merging
        this.engine.positionIterations = 8;
        this.engine.velocityIterations = 6;
        
        // Create container (circular bowl)
        this.setupContainer();
        
        // Game state
        this.score = 0;
        this.highScore = this.loadHighScore();
        this.combo = 0;
        this.maxCombo = 0;
        this.sessionScores = [];
        
        // Fruit management
        this.fruits = [];
        this.nextFruit = null;
        this.currentFruit = null;
        this.dropX = CONFIG.width / 2;
        this.canDrop = true;
        this.dropCooldownTimer = 0;
        
        // Game over detection
        this.gameOver = false;
        this.warningTimer = 0;
        this.aboveLineTimer = 0;
        
        // Particles for juice effects
        this.particles = [];
        
        // Merge tracking for chain reactions
        this.mergeQueue = [];
        this.processingMerges = false;
        
        // Game started flag
        this.gameStarted = false;
        
        // Initialize
        this.setupEventListeners();
        this.startGameLoop();
        
        // Update UI
        this.updateUI();
    }
    
    setupContainer() {
        const containerBodies = [];
        
        // Left wall
        const leftWall = Bodies.rectangle(
            CONFIG.containerX - 10,
            CONFIG.containerY + CONFIG.containerHeight / 2,
            20,
            CONFIG.containerHeight + 20,
            {
                isStatic: true,
                friction: 0.3,
                restitution: 0.1,
                render: { fillStyle: '#ff6b6b' }
            }
        );
        
        // Right wall
        const rightWall = Bodies.rectangle(
            CONFIG.containerX + CONFIG.containerWidth + 10,
            CONFIG.containerY + CONFIG.containerHeight / 2,
            20,
            CONFIG.containerHeight + 20,
            {
                isStatic: true,
                friction: 0.3,
                restitution: 0.1,
                render: { fillStyle: '#ff6b6b' }
            }
        );
        
        // Bottom (flat floor)
        const floor = Bodies.rectangle(
            CONFIG.containerX + CONFIG.containerWidth / 2,
            CONFIG.containerY + CONFIG.containerHeight + 10,
            CONFIG.containerWidth + 40,
            20,
            {
                isStatic: true,
                friction: 0.5,
                restitution: 0.05, // Very low bounce
                render: { fillStyle: '#ff6b6b' }
            }
        );
        
        containerBodies.push(leftWall, rightWall, floor);
        Composite.add(this.engine.world, containerBodies);
    }
    
    startGame() {
        document.getElementById('startScreen').classList.add('hidden');
        this.gameStarted = true;
        this.generateNextFruit();
        this.generateNextFruit(); // Current fruit
    }
    
    setupEventListeners() {
        this.canvas.addEventListener('mousemove', (e) => {
            if (!this.gameStarted || this.gameOver || !this.canDrop) return;
            const rect = this.canvas.getBoundingClientRect();
            this.dropX = e.clientX - rect.left;
            
            // Constrain within container bounds
            const maxLeft = CONFIG.containerX + 30;
            const maxRight = CONFIG.containerX + CONFIG.containerWidth - 30;
            this.dropX = Math.max(maxLeft, Math.min(maxRight, this.dropX));
        });
        
        this.canvas.addEventListener('click', (e) => {
            if (!this.gameStarted || this.gameOver || !this.canDrop) return;
            this.dropFruit();
        });
    }
    
    generateNextFruit() {
        if (this.currentFruit === null) {
            // First fruit
            const index = Math.floor(Math.random() * (CONFIG.maxStartFruitIndex + 1));
            this.currentFruit = index;
        } else {
            // Move next to current
            this.currentFruit = this.nextFruit;
        }
        
        // Generate new next fruit
        this.nextFruit = Math.floor(Math.random() * (CONFIG.maxStartFruitIndex + 1));
        
        // Update preview with colored circle
        const previewDiv = document.getElementById('nextFruitPreview');
        const nextFruitData = FRUITS[this.nextFruit];
        previewDiv.innerHTML = `<div style="width: 50px; height: 50px; border-radius: 50%; background: ${nextFruitData.color}; margin: 0 auto; border: 3px solid ${this.darkenColor(nextFruitData.color, 0.3)};"></div>`;
    }
    
    dropFruit() {
        if (!this.canDrop || this.gameOver) return;
        
        const fruitData = FRUITS[this.currentFruit];
        
        // Create physics body with minimal bounce
        const fruit = Bodies.circle(this.dropX, CONFIG.dropLineY, fruitData.radius, {
            restitution: 0.05, // Almost no bouncing
            friction: 0.8,
            density: 0.002,
            frictionAir: 0.02,
            label: `fruit_${this.currentFruit}`
        });
        
        // Store fruit metadata
        fruit.fruitIndex = this.currentFruit;
        fruit.merged = false;
        fruit.wobble = 0;
        fruit.targetWobble = 0;
        
        Composite.add(this.engine.world, fruit);
        this.fruits.push(fruit);
        
        // Set cooldown
        this.canDrop = false;
        this.dropCooldownTimer = CONFIG.dropCooldown;
        
        // Generate next fruit
        this.generateNextFruit();
    }
    
    checkMerges() {
        if (this.processingMerges) return;
        
        const bodies = Composite.allBodies(this.engine.world);
        const merged = new Set();
        let foundMerge = false;
        
        for (let i = 0; i < bodies.length; i++) {
            const bodyA = bodies[i];
            if (!bodyA.label.startsWith('fruit_') || bodyA.merged || merged.has(bodyA.id)) continue;
            if (typeof bodyA.fruitIndex === 'undefined') continue;
            
            for (let j = i + 1; j < bodies.length; j++) {
                const bodyB = bodies[j];
                if (!bodyB.label.startsWith('fruit_') || bodyB.merged || merged.has(bodyB.id)) continue;
                if (typeof bodyB.fruitIndex === 'undefined') continue;
                
                // Check if same fruit type
                if (bodyA.fruitIndex !== bodyB.fruitIndex) continue;
                
                // Check if touching - more generous collision detection
                const dist = Math.hypot(bodyA.position.x - bodyB.position.x, bodyA.position.y - bodyB.position.y);
                const radiusA = FRUITS[bodyA.fruitIndex].radius;
                const radiusB = FRUITS[bodyB.fruitIndex].radius;
                const touchDistance = radiusA + radiusB;
                
                // Merge if touching or overlapping
                if (dist < touchDistance * 1.1) {
                    // Mark for merging
                    merged.add(bodyA.id);
                    merged.add(bodyB.id);
                    bodyA.merged = true;
                    bodyB.merged = true;
                    foundMerge = true;
                    
                    this.mergeQueue.push({
                        bodyA,
                        bodyB,
                        newIndex: bodyA.fruitIndex + 1
                    });
                    
                    break; // Only merge once per fruit
                }
            }
        }
        
        if (foundMerge && this.mergeQueue.length > 0) {
            // Process merges in next frame to avoid physics issues
            setTimeout(() => this.processMerges(), 16);
        }
    }
    
    processMerges() {
        this.processingMerges = true;
        
        while (this.mergeQueue.length > 0) {
            const merge = this.mergeQueue.shift();
            const { bodyA, bodyB, newIndex } = merge;
            
            // Check if bodies still exist
            if (!Composite.get(this.engine.world, bodyA.id, 'body') || 
                !Composite.get(this.engine.world, bodyB.id, 'body')) {
                continue;
            }
            
            // Calculate merge position (weighted by mass)
            const totalMass = bodyA.mass + bodyB.mass;
            const mergeX = (bodyA.position.x * bodyA.mass + bodyB.position.x * bodyB.mass) / totalMass;
            const mergeY = (bodyA.position.y * bodyA.mass + bodyB.position.y * bodyB.mass) / totalMass;
            
            // Remove old fruits
            Composite.remove(this.engine.world, bodyA);
            Composite.remove(this.engine.world, bodyB);
            this.fruits = this.fruits.filter(f => f.id !== bodyA.id && f.id !== bodyB.id);
            
            // Check if we can create a bigger fruit
            if (newIndex < FRUITS.length) {
                const newFruitData = FRUITS[newIndex];
                
                // Create new merged fruit
                const newFruit = Bodies.circle(mergeX, mergeY, newFruitData.radius, {
                    restitution: 0.05,
                    friction: 0.8,
                    density: 0.002,
                    frictionAir: 0.02,
                    label: `fruit_${newIndex}`
                });
                
                newFruit.fruitIndex = newIndex;
                newFruit.merged = false;
                newFruit.wobble = 0.5; // Start with wobble
                newFruit.targetWobble = 0;
                
                // Apply small upward velocity for "pop" effect
                Body.setVelocity(newFruit, { 
                    x: (bodyA.velocity.x + bodyB.velocity.x) / 4, 
                    y: -3 
                });
                
                Composite.add(this.engine.world, newFruit);
                this.fruits.push(newFruit);
                
                // Juice particles
                this.createJuiceParticles(mergeX, mergeY, newFruitData.color);
                
                // Update score with combo
                this.combo++;
                const comboMultiplier = Math.min(this.combo, 10);
                const points = newFruitData.points * comboMultiplier;
                this.score += points;
                
                // Show combo text
                if (this.combo > 1) {
                    this.showComboText();
                }
                
                this.maxCombo = Math.max(this.maxCombo, this.combo);
            }
        }
        
        this.processingMerges = false;
        this.updateUI();
    }
    
    createJuiceParticles(x, y, color) {
        for (let i = 0; i < CONFIG.particleCount; i++) {
            const angle = (Math.PI * 2 * i) / CONFIG.particleCount;
            const speed = 3 + Math.random() * 3;
            
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                color,
                life: 30,
                maxLife: 30,
                size: 4 + Math.random() * 4
            });
        }
    }
    
    updateParticles() {
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            
            p.x += p.vx;
            p.y += p.vy;
            p.vy += 0.2; // Gravity
            p.vx *= 0.98;
            p.life--;
            
            if (p.life <= 0) {
                this.particles.splice(i, 1);
            }
        }
    }
    
    showComboText() {
        const comboText = document.getElementById('comboText');
        const messageIndex = Math.min(Math.floor(this.combo / 3), CONFIG.comboMessages.length - 1);
        comboText.textContent = CONFIG.comboMessages[messageIndex];
        comboText.classList.remove('show');
        
        // Force reflow
        void comboText.offsetWidth;
        comboText.classList.add('show');
        
        setTimeout(() => {
            comboText.classList.remove('show');
        }, 1000);
    }
    
    checkGameOver() {
        if (this.gameOver) return;
        
        let anyAboveLine = false;
        
        for (const fruit of this.fruits) {
            if (fruit.position.y - FRUITS[fruit.fruitIndex].radius < CONFIG.warningLineY) {
                anyAboveLine = true;
                break;
            }
        }
        
        if (anyAboveLine) {
            this.aboveLineTimer++;
            
            // Show warning
            const warningText = document.getElementById('warningText');
            warningText.classList.add('show');
            
            // Game over after 3 seconds
            if (this.aboveLineTimer >= CONFIG.gameOverDelay) {
                this.triggerGameOver();
            }
        } else {
            this.aboveLineTimer = 0;
            const warningText = document.getElementById('warningText');
            warningText.classList.remove('show');
        }
    }
    
    triggerGameOver() {
        this.gameOver = true;
        
        // Save score to session
        this.sessionScores.push({
            score: this.score,
            combo: this.maxCombo
        });
        
        // Sort and keep top 5
        this.sessionScores.sort((a, b) => b.score - a.score);
        this.sessionScores = this.sessionScores.slice(0, 5);
        
        // Update high score
        if (this.score > this.highScore) {
            this.highScore = this.score;
            this.saveHighScore();
        }
        
        // Update leaderboard
        this.updateLeaderboard();
        
        // Show game over screen
        document.getElementById('finalScore').textContent = `Final Score: ${this.score.toLocaleString()}`;
        document.getElementById('finalCombo').textContent = `Best Combo: ×${this.maxCombo}`;
        document.getElementById('gameOverScreen').classList.add('show');
    }
    
    restart() {
        // Clear all fruits
        for (const fruit of this.fruits) {
            Composite.remove(this.engine.world, fruit);
        }
        this.fruits = [];
        this.particles = [];
        this.mergeQueue = [];
        
        // Reset state
        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.gameOver = false;
        this.gameStarted = true;
        this.canDrop = true;
        this.dropCooldownTimer = 0;
        this.aboveLineTimer = 0;
        this.warningTimer = 0;
        this.currentFruit = null;
        
        // Generate new fruits
        this.generateNextFruit();
        this.generateNextFruit();
        
        // Hide game over screen
        document.getElementById('gameOverScreen').classList.remove('show');
        document.getElementById('warningText').classList.remove('show');
        
        // Update UI
        this.updateUI();
    }
    
    updateUI() {
        document.getElementById('currentScore').textContent = this.score.toLocaleString();
        document.getElementById('currentCombo').textContent = `×${Math.max(1, this.combo)}`;
        document.getElementById('highScore').textContent = this.highScore.toLocaleString();
    }
    
    updateLeaderboard() {
        const scoresList = document.getElementById('scoresList');
        scoresList.innerHTML = '';
        
        if (this.sessionScores.length === 0) {
            scoresList.innerHTML = '<li style="background: #ddd; color: #666;">No scores yet</li>';
            return;
        }
        
        this.sessionScores.forEach((scoreData, index) => {
            const li = document.createElement('li');
            li.innerHTML = `
                <span>#${index + 1}</span>
                <span>${scoreData.score.toLocaleString()} pts (×${scoreData.combo} combo)</span>
            `;
            scoresList.appendChild(li);
        });
    }
    
    loadHighScore() {
        const saved = localStorage.getItem('fruitMergeHighScore');
        return saved ? parseInt(saved) : 0;
    }
    
    saveHighScore() {
        localStorage.setItem('fruitMergeHighScore', this.highScore.toString());
    }
    
    update() {
        // Update physics (multiple steps for better collision detection)
        Engine.update(this.engine, 1000 / 60);
        
        // Check merges multiple times per frame for reliability
        if (this.frameCounter % 3 === 0) {
            this.checkMerges();
        }
        this.frameCounter = (this.frameCounter || 0) + 1;
        
        // Update cooldown
        if (this.dropCooldownTimer > 0) {
            this.dropCooldownTimer--;
            if (this.dropCooldownTimer === 0) {
                this.canDrop = true;
                this.combo = 0; // Reset combo when ready to drop again
            }
        }
        
        // Update particles
        this.updateParticles();
        
        // Update wobble
        for (const fruit of this.fruits) {
            if (fruit.wobble > 0) {
                fruit.wobble *= 0.9;
                if (fruit.wobble < 0.01) fruit.wobble = 0;
            }
        }
        
        // Check game over
        this.checkGameOver();
    }
    
    render() {
        // Clear canvas
        this.ctx.fillStyle = '#fff5e6';
        this.ctx.fillRect(0, 0, CONFIG.width, CONFIG.height);
        
        // Draw container (rectangular jar with flat bottom)
        this.ctx.strokeStyle = '#ff6b6b';
        this.ctx.lineWidth = 8;
        this.ctx.strokeRect(
            CONFIG.containerX,
            CONFIG.containerY,
            CONFIG.containerWidth,
            CONFIG.containerHeight
        );
        
        // Draw bottom line (emphasize flat bottom)
        this.ctx.strokeStyle = '#ff4444';
        this.ctx.lineWidth = 10;
        this.ctx.beginPath();
        this.ctx.moveTo(CONFIG.containerX, CONFIG.containerY + CONFIG.containerHeight);
        this.ctx.lineTo(CONFIG.containerX + CONFIG.containerWidth, CONFIG.containerY + CONFIG.containerHeight);
        this.ctx.stroke();
        
        // Draw drop line
        this.ctx.strokeStyle = 'rgba(100, 100, 100, 0.3)';
        this.ctx.lineWidth = 2;
        this.ctx.setLineDash([10, 5]);
        this.ctx.beginPath();
        this.ctx.moveTo(CONFIG.containerX, CONFIG.dropLineY);
        this.ctx.lineTo(CONFIG.containerX + CONFIG.containerWidth, CONFIG.dropLineY);
        this.ctx.stroke();
        this.ctx.setLineDash([]);
        
        // Draw warning line
        this.ctx.strokeStyle = this.aboveLineTimer > 0 ? 'rgba(255, 0, 0, 0.6)' : 'rgba(255, 0, 0, 0.3)';
        this.ctx.lineWidth = 3;
        this.ctx.beginPath();
        this.ctx.moveTo(CONFIG.containerX, CONFIG.warningLineY);
        this.ctx.lineTo(CONFIG.containerX + CONFIG.containerWidth, CONFIG.warningLineY);
        this.ctx.stroke();
        
        // Draw particles
        for (const p of this.particles) {
            const alpha = p.life / p.maxLife;
            this.ctx.fillStyle = p.color + Math.floor(alpha * 255).toString(16).padStart(2, '0');
            this.ctx.beginPath();
            this.ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
            this.ctx.fill();
        }
        
        // Draw fruits
        for (const fruit of this.fruits) {
            if (!fruit || typeof fruit.fruitIndex === 'undefined') continue;
            if (fruit.fruitIndex >= FRUITS.length) continue;
            
            const fruitData = FRUITS[fruit.fruitIndex];
            const x = fruit.position.x;
            const y = fruit.position.y;
            const radius = fruitData.radius;
            
            // Wobble effect
            const wobbleOffset = Math.sin(Date.now() * 0.01) * fruit.wobble * 3;
            const squish = 1 - fruit.wobble * 0.1;
            
            // Shadow
            this.ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
            this.ctx.beginPath();
            this.ctx.ellipse(x, y + radius + 3, radius * 0.9, radius * 0.25, 0, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Draw cartoony fruit body
            this.ctx.save();
            this.ctx.translate(x + wobbleOffset, y);
            
            // Main body (squishable circle)
            this.ctx.fillStyle = fruitData.color;
            this.ctx.beginPath();
            this.ctx.ellipse(0, 0, radius, radius * squish, 0, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Darker outline for cartoon effect
            this.ctx.strokeStyle = this.darkenColor(fruitData.color, 0.3);
            this.ctx.lineWidth = radius * 0.08;
            this.ctx.stroke();
            
            // Shine highlight (cartoon style)
            const gradient = this.ctx.createRadialGradient(
                -radius * 0.25, -radius * 0.25, 0,
                0, 0, radius
            );
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
            gradient.addColorStop(0.3, 'rgba(255, 255, 255, 0.3)');
            gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
            this.ctx.fillStyle = gradient;
            this.ctx.beginPath();
            this.ctx.ellipse(0, 0, radius, radius * squish, 0, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Draw cute smiley face
            if (radius > 15) {
                this.ctx.fillStyle = '#000';
                const eyeSize = radius * 0.12;
                const eyeOffset = radius * 0.3;
                
                // Left eye
                this.ctx.beginPath();
                this.ctx.arc(-eyeOffset, -radius * 0.15, eyeSize, 0, Math.PI * 2);
                this.ctx.fill();
                
                // Right eye
                this.ctx.beginPath();
                this.ctx.arc(eyeOffset, -radius * 0.15, eyeSize, 0, Math.PI * 2);
                this.ctx.fill();
                
                // Smile
                this.ctx.strokeStyle = '#000';
                this.ctx.lineWidth = radius * 0.08;
                this.ctx.lineCap = 'round';
                this.ctx.beginPath();
                this.ctx.arc(0, radius * 0.1, radius * 0.4, 0.3, Math.PI - 0.3);
                this.ctx.stroke();
                
                // Rosy cheeks
                this.ctx.fillStyle = 'rgba(255, 150, 150, 0.4)';
                this.ctx.beginPath();
                this.ctx.arc(-eyeOffset * 1.3, radius * 0.05, radius * 0.15, 0, Math.PI * 2);
                this.ctx.fill();
                this.ctx.beginPath();
                this.ctx.arc(eyeOffset * 1.3, radius * 0.05, radius * 0.15, 0, Math.PI * 2);
                this.ctx.fill();
            }
            
            this.ctx.restore();
        }
        
        // Draw preview fruit at drop position
        if (this.gameStarted && this.canDrop && !this.gameOver && typeof this.currentFruit !== 'undefined') {
            const previewFruit = FRUITS[this.currentFruit];
            this.ctx.globalAlpha = 0.5;
            
            // Draw preview as cartoon fruit
            this.ctx.fillStyle = previewFruit.color;
            this.ctx.beginPath();
            this.ctx.arc(this.dropX, CONFIG.dropLineY, previewFruit.radius, 0, Math.PI * 2);
            this.ctx.fill();
            
            // Outline
            this.ctx.strokeStyle = this.darkenColor(previewFruit.color, 0.3);
            this.ctx.lineWidth = previewFruit.radius * 0.08;
            this.ctx.stroke();
            
            this.ctx.globalAlpha = 1;
        }
    }
    
    darkenColor(color, amount) {
        // Convert hex to RGB and darken
        const hex = color.replace('#', '');
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        
        const newR = Math.floor(r * (1 - amount));
        const newG = Math.floor(g * (1 - amount));
        const newB = Math.floor(b * (1 - amount));
        
        return `rgb(${newR}, ${newG}, ${newB})`;
    }
    
    startGameLoop() {
        const loop = () => {
            this.update();
            this.render();
            requestAnimationFrame(loop);
        };
        loop();
    }
}

// Initialize game when page loads
let game;
window.addEventListener('load', () => {
    game = new FruitMergeGame();
});

