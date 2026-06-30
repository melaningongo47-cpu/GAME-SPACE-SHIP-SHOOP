/* ==========================================================================
   NEON STRIKER - GAME CODE
   Logika Game Loop, Rendering Canvas, Audio Sintetis, & Mekanisme Game
   ========================================================================== */

// --- KONFIGURASI DAN STATE GAME ---
const CANVAS_WIDTH = 800;
const CANVAS_HEIGHT = 600;

const STATE = {
    MENU: 'MENU',
    PLAYING: 'PLAYING',
    PAUSED: 'PAUSED',
    GAMEOVER: 'GAMEOVER'
};

let currentGameState = STATE.MENU;
let score = 0;
let highscore = 0;
let multiplier = 1;
let multiplierTimer = 0;
const MULTIPLIER_MAX_TIME = 300; // Frame duration (~5s)

// Objek Game
let player;
let enemies = [];
let lasers = [];
let enemyLasers = [];
let powerups = [];
let particles = [];
let stars = [];

// Grid Latar Belakang (Synthwave Perspective Grid)
let gridLines = [0.01, 0.03, 0.07, 0.15, 0.28, 0.48, 0.72, 1.0];
let gridOffset = 0;
const GRID_SPEED = 0.005;

// Kontrol Keyboard
const keys = {
    a: false,
    d: false,
    ArrowLeft: false,
    ArrowRight: false,
    Space: false
};

// Kontrol Mouse/Touch
let mouseX = CANVAS_WIDTH / 2;
let isMouseDown = false;
let useMouseControl = false;

// Variabel Gameplay & Spawning
let gameFrame = 0;
let enemySpawnRate = 120; // Muncul setiap X frame
let lastSpawnFrame = 0;
let bossActive = false;
let scoreToNextBoss = 2000;
let difficultyLevel = 1;

// Efek Layar
let screenShake = 0;

// Inisialisasi Canvas
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

// --- AUDIO GENERATOR (WEB AUDIO API) ---
class SoundGenerator {
    constructor() {
        this.ctx = null;
        this.bgmInterval = null;
        this.bgmStep = 0;
        this.bgmPlaying = false;
    }

    init() {
        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        }
        if (this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playShoot() {
        if (!this.ctx) return;
        this.init();
        
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(800, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(100, this.ctx.currentTime + 0.12);
        
        gain.gain.setValueAtTime(0.08, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.12);
        
        osc.start();
        osc.stop(this.ctx.currentTime + 0.12);
    }

    playEnemyShoot() {
        if (!this.ctx) return;
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'sine';
        osc.frequency.setValueAtTime(400, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(100, this.ctx.currentTime + 0.2);
        
        gain.gain.setValueAtTime(0.05, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.2);
        
        osc.start();
        osc.stop(this.ctx.currentTime + 0.2);
    }

    playExplosion(isLarge = false) {
        if (!this.ctx) return;
        this.init();
        
        let duration = isLarge ? 0.6 : 0.3;
        let startFreq = isLarge ? 150 : 250;
        let endFreq = 10;
        
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(startFreq, this.ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(endFreq, this.ctx.currentTime + duration);
        
        // Buat distorsi menggunakan lowpass filter
        let filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(300, this.ctx.currentTime);
        filter.frequency.exponentialRampToValueAtTime(50, this.ctx.currentTime + duration);
        
        osc.disconnect(gain);
        osc.connect(filter);
        filter.connect(gain);
        
        gain.gain.setValueAtTime(0.2, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
        
        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    playPowerup() {
        if (!this.ctx) return;
        this.init();
        
        let now = this.ctx.currentTime;
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.setValueAtTime(450, now + 0.08);
        osc.frequency.setValueAtTime(600, now + 0.16);
        osc.frequency.linearRampToValueAtTime(1000, now + 0.3);
        
        gain.gain.setValueAtTime(0.12, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3);
        
        osc.start();
        osc.stop(now + 0.3);
    }

    playHurt() {
        if (!this.ctx) return;
        this.init();
        
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, this.ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(60, this.ctx.currentTime + 0.25);
        
        gain.gain.setValueAtTime(0.15, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.25);
        
        osc.start();
        osc.stop(this.ctx.currentTime + 0.25);
    }

    startBGM() {
        if (this.bgmPlaying) return;
        this.init();
        this.bgmPlaying = true;
        this.bgmStep = 0;
        
        // Bassline Synthwave Sederhana
        // Kunci nada dalam Hertz: A1(55), C2(65.4), D2(73.4), E2(82.4)
        const notes = [
            55, 55, 55, 55, 
            65.4, 65.4, 73.4, 82.4,
            55, 55, 55, 55,
            82.4, 82.4, 73.4, 65.4
        ];
        
        this.bgmInterval = setInterval(() => {
            if (currentGameState !== STATE.PLAYING) return;
            if (!this.ctx) return;
            
            let now = this.ctx.currentTime;
            let osc = this.ctx.createOscillator();
            let gain = this.ctx.createGain();
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            
            osc.type = 'sawtooth';
            // Frekuensi nada bass
            let freq = notes[this.bgmStep % notes.length];
            osc.frequency.setValueAtTime(freq, now);
            
            // Tambahkan lowpass filter agar bass berbunyi hangat & retro
            let filter = this.ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(250, now);
            
            osc.disconnect(gain);
            osc.connect(filter);
            filter.connect(gain);
            
            gain.gain.setValueAtTime(0.08, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
            
            osc.start(now);
            osc.stop(now + 0.25);
            
            // Tambahkan ketukan drum hi-hat prosedural setiap langkah ganjil
            if (this.bgmStep % 2 === 1) {
                this.playHihat();
            }
            
            // Melodi synthwave acak terkadang berbunyi
            if (this.bgmStep % 8 === 0 && Math.random() > 0.4) {
                this.playSynthMelody(freq * 4); // Oktaf lebih tinggi
            }
            
            this.bgmStep++;
        }, 200); // 120 BPM (1/8 notes)
    }

    playHihat() {
        // Synthesize a retro high-hat sound using white noise (simulated with random sine/sawtooth frequencies)
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(10000, this.ctx.currentTime);
        
        let filter = this.ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.setValueAtTime(7000, this.ctx.currentTime);
        
        osc.disconnect(gain);
        osc.connect(filter);
        filter.connect(gain);
        
        gain.gain.setValueAtTime(0.02, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.05);
        
        osc.start();
        osc.stop(this.ctx.currentTime + 0.06);
    }

    playSynthMelody(baseFreq) {
        let now = this.ctx.currentTime;
        let osc = this.ctx.createOscillator();
        let gain = this.ctx.createGain();
        osc.connect(gain);
        gain.connect(this.ctx.destination);
        
        osc.type = 'triangle';
        // Skala nada minor pentatonis
        let multipliers = [1.0, 1.2, 1.25, 1.5, 1.8];
        let mult = multipliers[Math.floor(Math.random() * multipliers.length)];
        let freq = baseFreq * mult;
        
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.linearRampToValueAtTime(freq * 1.05, now + 0.4);
        
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
        
        osc.start(now);
        osc.stop(now + 0.45);
    }

    stopBGM() {
        if (this.bgmInterval) {
            clearInterval(this.bgmInterval);
            this.bgmInterval = null;
        }
        this.bgmPlaying = false;
    }
}

const sound = new SoundGenerator();

// --- SISTEM PARTIKEL & BINTANG ---
class Star {
    constructor() {
        this.reset(true);
    }

    reset(randomY = false) {
        this.x = Math.random() * CANVAS_WIDTH;
        this.y = randomY ? Math.random() * CANVAS_HEIGHT : -10;
        this.size = Math.random() * 2 + 0.5;
        this.speed = Math.random() * 3 + 1;
        // Palet warna bintang neon
        let colors = ['#00f0ff', '#ff007f', '#ffffff', '#9d00ff'];
        this.color = colors[Math.floor(Math.random() * colors.length)];
    }

    update() {
        let speedMult = player && player.activePowerup === 'TIME' ? 0.4 : 1;
        this.y += this.speed * speedMult;
        if (this.y > CANVAS_HEIGHT) {
            this.reset();
        }
    }

    draw() {
        ctx.fillStyle = this.color;
        ctx.shadowBlur = this.size * 2;
        ctx.shadowColor = this.color;
        ctx.fillRect(this.x, this.y, this.size, this.size);
        ctx.shadowBlur = 0; // Reset shadow
    }
}

class Particle {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.size = Math.random() * 4 + 1;
        
        let angle = Math.random() * Math.PI * 2;
        let speed = Math.random() * 5 + 1;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        
        this.alpha = 1;
        this.decay = Math.random() * 0.03 + 0.015;
    }

    update() {
        let timeScale = player && player.activePowerup === 'TIME' ? 0.5 : 1;
        this.x += this.vx * timeScale;
        this.y += this.vy * timeScale;
        this.alpha -= this.decay;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function spawnExplosion(x, y, color, count = 15) {
    for (let i = 0; i < count; i++) {
        particles.push(new Particle(x, y, color));
    }
}

// --- ENTITAS LAINNYA: LASER & POWER-UP ---
class Laser {
    constructor(x, y, dy, isPlayer = true, color = '#39ff14', angle = 0) {
        this.x = x;
        this.y = y;
        this.width = 4;
        this.height = 16;
        this.speed = 12;
        this.dy = dy; // Arah Y (-1 untuk player, 1 untuk musuh)
        this.isPlayer = isPlayer;
        this.color = color;
        this.angle = angle; // Untuk triple shot (sudut serong)
    }

    update() {
        let timeScale = !this.isPlayer && player && player.activePowerup === 'TIME' ? 0.4 : 1;
        
        if (this.angle !== 0) {
            this.x += Math.sin(this.angle) * this.speed * timeScale;
        }
        this.y += this.dy * this.speed * timeScale;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = this.color;
        
        ctx.fillRect(-this.width / 2, -this.height / 2, this.width, this.height);
        ctx.restore();
    }
}

class Powerup {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.width = 24;
        this.height = 24;
        this.speed = 2.5;
        
        // Jenis power-up acak
        const types = ['TRIPLE', 'SHIELD', 'TIME', 'REPAIR'];
        this.type = types[Math.floor(Math.random() * types.length)];
        
        switch(this.type) {
            case 'TRIPLE':
                this.color = '#ffea00'; // Yellow
                this.label = 'T';
                break;
            case 'SHIELD':
                this.color = '#00f0ff'; // Cyan
                this.label = 'S';
                break;
            case 'TIME':
                this.color = '#9d00ff'; // Purple
                this.label = 'W';
                break;
            case 'REPAIR':
                this.color = '#ff007f'; // Pink
                this.label = 'R';
                break;
        }
    }

    update() {
        let timeScale = player && player.activePowerup === 'TIME' ? 0.5 : 1;
        this.y += this.speed * timeScale;
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        
        // Pulse animation
        let pulse = 1 + Math.sin(gameFrame * 0.1) * 0.1;
        ctx.scale(pulse, pulse);
        
        // Glowing Outer Ring
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 2;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        
        ctx.beginPath();
        ctx.arc(0, 0, this.width / 2, 0, Math.PI * 2);
        ctx.stroke();
        
        // Fill Background semi-transparent
        ctx.fillStyle = 'rgba(5, 5, 15, 0.8)';
        ctx.fill();
        
        // Text Label
        ctx.fillStyle = this.color;
        ctx.font = 'bold 12px "Orbitron", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(this.label, 0, 1);
        
        ctx.restore();
    }
}

// --- ENTITAS UTAMA: PEMAIN (PLAYER) ---
class Player {
    constructor() {
        this.width = 44;
        this.height = 40;
        this.x = CANVAS_WIDTH / 2;
        this.y = CANVAS_HEIGHT - 80;
        this.speed = 6.5;
        
        this.maxHp = 100;
        this.hp = 100;
        
        this.maxShield = 100;
        this.shield = 0;
        
        this.activePowerup = null;
        this.powerupTimer = 0;
        this.powerupDuration = 480; // 8 detik (~60 fps)
        
        this.shootCooldown = 0;
        this.shootRate = 12; // Tembak setiap 12 frame
    }

    update() {
        // Pergerakan Keyboard
        if (!useMouseControl) {
            if (keys.a || keys.ArrowLeft) {
                this.x -= this.speed;
            }
            if (keys.d || keys.ArrowRight) {
                this.x += this.speed;
            }
        } else {
            // Pergerakan Mouse (Interpolasi Halus)
            let dx = mouseX - this.x;
            this.x += dx * 0.15;
        }

        // Batasi Pesawat di dalam Canvas
        if (this.x < this.width / 2) this.x = this.width / 2;
        if (this.x > CANVAS_WIDTH - this.width / 2) this.x = CANVAS_WIDTH - this.width / 2;

        // Manajemen Tembakan
        if (this.shootCooldown > 0) this.shootCooldown--;
        
        if ((keys.Space || isMouseDown || useMouseControl) && this.shootCooldown === 0) {
            this.shoot();
        }

        // Kurangi Timer Powerup jika aktif
        if (this.activePowerup) {
            this.powerupTimer--;
            
            // Perbarui Power-up HUD Bar
            const bar = document.getElementById('powerup-bar-inner');
            if (bar) {
                const percent = (this.powerupTimer / this.powerupDuration) * 100;
                bar.style.width = `${percent}%`;
            }
            
            if (this.powerupTimer <= 0) {
                this.deactivatePowerup();
            }
        }
    }

    shoot() {
        sound.playShoot();
        this.shootCooldown = this.shootRate;

        if (this.activePowerup === 'TRIPLE') {
            // Tembakan Triple (Lurus dan serong kiri-kanan)
            lasers.push(new Laser(this.x, this.y - 15, -1, true, '#ffea00', 0));
            lasers.push(new Laser(this.x - 10, this.y - 10, -1, true, '#ffea00', -0.2));
            lasers.push(new Laser(this.x + 10, this.y - 10, -1, true, '#ffea00', 0.2));
        } else {
            // Tembakan Tunggal Biasa
            lasers.push(new Laser(this.x, this.y - 15, -1, true, '#00f0ff', 0));
        }
    }

    takeDamage(amount) {
        if (this.activePowerup === 'SHIELD') {
            // Kurangi perisai terlebih dahulu jika ada
            this.shield -= amount;
            if (this.shield < 0) {
                this.shield = 0;
            }
            screenShake = 6;
            sound.playHurt();
            this.updateHUD();
            return;
        }

        this.hp -= amount;
        if (this.hp < 0) this.hp = 0;
        
        screenShake = 14;
        sound.playHurt();
        spawnExplosion(this.x, this.y, '#ff007f', 8);
        this.updateHUD();

        // Reset multiplier jika terkena serangan
        resetMultiplier();

        if (this.hp <= 0) {
            triggerGameOver('Pesawat Anda meledak terkena serangan musuh!');
        }
    }

    activatePowerup(type) {
        sound.playPowerup();
        
        if (type === 'REPAIR') {
            this.hp = Math.min(this.maxHp, this.hp + 30);
            this.updateHUD();
            spawnExplosion(this.x, this.y, '#ff007f', 6);
            return;
        }
        
        if (type === 'SHIELD') {
            this.shield = this.maxShield;
            this.updateHUD();
        }

        this.activePowerup = type;
        this.powerupTimer = this.powerupDuration;

        // Tampilkan HUD Power-up
        const pName = document.getElementById('powerup-name');
        const pHud = document.getElementById('powerup-hud');
        if (pName && pHud) {
            pName.textContent = type === 'TRIPLE' ? 'TRIPLE SHOT' : 
                              type === 'SHIELD' ? 'FORCE SHIELD' : 'TIME WARP';
            
            // Set warna HUD power-up sesuai jenisnya
            let color = type === 'TRIPLE' ? '#ffea00' : type === 'SHIELD' ? '#00f0ff' : '#9d00ff';
            pName.style.color = color;
            pName.style.textShadow = `0 0 10px ${color}`;
            document.getElementById('powerup-bar-inner').style.backgroundColor = color;
            document.getElementById('powerup-bar-inner').style.boxShadow = `0 0 8px ${color}`;
            
            pHud.classList.remove('hidden');
        }
    }

    deactivatePowerup() {
        this.activePowerup = null;
        this.powerupTimer = 0;
        const pHud = document.getElementById('powerup-hud');
        if (pHud) {
            pHud.classList.add('hidden');
        }
    }

    updateHUD() {
        const hpBar = document.getElementById('hp-bar-inner');
        const shieldBar = document.getElementById('shield-bar-inner');
        
        if (hpBar) {
            hpBar.style.width = `${Math.max(0, this.hp)}%`;
        }
        if (shieldBar) {
            shieldBar.style.width = `${Math.max(0, this.shield)}%`;
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);

        // Efek Shield Glow
        if (this.activePowerup === 'SHIELD' && this.shield > 0) {
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 2;
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#00f0ff';
            ctx.beginPath();
            ctx.arc(0, 0, this.width * 0.9, 0, Math.PI * 2);
            ctx.stroke();
            
            // Aura shield semi-transparan
            ctx.fillStyle = 'rgba(0, 240, 255, 0.08)';
            ctx.fill();
        }

        // Rocket Thruster Flame (Menggambar api pendorong dinamis)
        let flameHeight = 12 + Math.sin(gameFrame * 0.4) * 4;
        ctx.fillStyle = gameFrame % 2 === 0 ? '#ff007f' : '#ffea00';
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#ff007f';
        ctx.beginPath();
        ctx.moveTo(-6, this.height / 2);
        ctx.lineTo(0, this.height / 2 + flameHeight);
        ctx.lineTo(6, this.height / 2);
        ctx.closePath();
        ctx.fill();

        // Menggambar Pesawat Pemain (Sleek Neon Triangular Jet)
        ctx.strokeStyle = '#00f0ff';
        ctx.fillStyle = 'rgba(5, 5, 20, 0.9)';
        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 10;
        ctx.shadowColor = '#00f0ff';

        ctx.beginPath();
        ctx.moveTo(0, -this.height / 2); // Hidung jet
        ctx.lineTo(this.width / 2, this.height / 2); // Sayap kanan
        ctx.lineTo(this.width * 0.25, this.height * 0.25); // Lekukan kanan
        ctx.lineTo(-this.width * 0.25, this.height * 0.25); // Lekukan kiri
        ctx.lineTo(-this.width / 2, this.height / 2); // Sayap kiri
        ctx.closePath();
        
        ctx.fill();
        ctx.stroke();

        // Detail Garis Neon Sayap / Core
        ctx.strokeStyle = '#ff007f';
        ctx.lineWidth = 1.5;
        ctx.shadowColor = '#ff007f';
        ctx.beginPath();
        ctx.moveTo(0, -this.height * 0.1);
        ctx.lineTo(0, this.height * 0.2);
        ctx.moveTo(-10, this.height * 0.15);
        ctx.lineTo(10, this.height * 0.15);
        ctx.stroke();

        ctx.restore();
    }
}

// --- ENTITAS MUSUH (ENEMY CLASS) ---
class Enemy {
    constructor(x, y, type = 'SCOUT') {
        this.x = x;
        this.y = y;
        this.type = type;
        
        // Properti Berdasarkan Tipe Musuh
        switch(type) {
            case 'SCOUT':
                this.width = 32;
                this.height = 28;
                this.hp = 1;
                this.speed = 3;
                this.color = '#00f0ff'; // Cyan
                this.scoreValue = 100;
                break;
                
            case 'STINGER':
                this.width = 36;
                this.height = 32;
                this.hp = 2;
                this.speed = 2;
                this.color = '#ff007f'; // Magenta/Pink
                this.scoreValue = 250;
                this.horizontalRange = Math.random() * 3 + 1; // Kecepatan zig-zag
                this.horizontalDir = Math.random() > 0.5 ? 1 : -1;
                this.shootCooldown = Math.random() * 120 + 80;
                break;
                
            case 'BOSS':
                this.width = 120;
                this.height = 80;
                this.maxHp = 30 + difficultyLevel * 10;
                this.hp = this.maxHp;
                this.speed = 1.2;
                this.color = '#9d00ff'; // Purple
                this.scoreValue = 1500;
                this.dirX = 1;
                this.shootCooldown = 90;
                this.attackPattern = 0;
                break;
        }
    }

    update() {
        let timeScale = player && player.activePowerup === 'TIME' ? 0.35 : 1;

        if (this.type === 'SCOUT') {
            this.y += this.speed * timeScale;
        } 
        else if (this.type === 'STINGER') {
            this.y += this.speed * timeScale;
            this.x += this.horizontalRange * this.horizontalDir * timeScale;
            
            // Memantul dari batas layar samping
            if (this.x < this.width / 2 || this.x > CANVAS_WIDTH - this.width / 2) {
                this.horizontalDir *= -1;
            }

            // Pola Menembak Stinger
            if (this.y > 50 && this.y < CANVAS_HEIGHT - 100) {
                this.shootCooldown -= timeScale;
                if (this.shootCooldown <= 0) {
                    this.shoot();
                    this.shootCooldown = Math.random() * 160 + 100;
                }
            }
        }
        else if (this.type === 'BOSS') {
            // Boss turun perlahan ke batas y = 100, lalu bergerak ke samping
            if (this.y < 110) {
                this.y += 1.5 * timeScale;
            } else {
                this.x += this.speed * this.dirX * timeScale;
                if (this.x < this.width / 2 + 50 || this.x > CANVAS_WIDTH - this.width / 2 - 50) {
                    this.dirX *= -1;
                }

                // Sistem Menembak Boss
                this.shootCooldown -= timeScale;
                if (this.shootCooldown <= 0) {
                    this.bossShootPattern();
                    this.shootCooldown = 90 - (difficultyLevel * 5); // Tembak lebih cepat sesuai level
                }
            }
        }
    }

    shoot() {
        sound.playEnemyShoot();
        enemyLasers.push(new Laser(this.x, this.y + 15, 1, false, '#ff007f', 0));
    }

    bossShootPattern() {
        sound.playEnemyShoot();
        this.attackPattern = (this.attackPattern + 1) % 3;

        if (this.attackPattern === 0) {
            // Tembakan menyebar (Spread-shot)
            enemyLasers.push(new Laser(this.x, this.y + 30, 1, false, '#9d00ff', 0));
            enemyLasers.push(new Laser(this.x - 20, this.y + 25, 1, false, '#9d00ff', -0.25));
            enemyLasers.push(new Laser(this.x + 20, this.y + 25, 1, false, '#9d00ff', 0.25));
        } 
        else if (this.attackPattern === 1) {
            // Dua tembakan laser lurus dari sayap kiri & kanan
            enemyLasers.push(new Laser(this.x - 40, this.y + 25, 1, false, '#00f0ff', 0));
            enemyLasers.push(new Laser(this.x + 40, this.y + 25, 1, false, '#00f0ff', 0));
        }
        else if (this.attackPattern === 2) {
            // Hujan laser lambat tapi rapat
            for(let i = -2; i <= 2; i++) {
                enemyLasers.push(new Laser(this.x + (i * 20), this.y + 30, 0.8, false, '#ff007f', i * 0.1));
            }
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);

        ctx.lineWidth = 2.5;
        ctx.shadowBlur = 10;
        ctx.shadowColor = this.color;
        ctx.strokeStyle = this.color;
        ctx.fillStyle = 'rgba(10, 5, 20, 0.9)';

        if (this.type === 'SCOUT') {
            // Scout Shape (Segitiga menghadap ke bawah dengan sirip samping)
            ctx.beginPath();
            ctx.moveTo(0, this.height / 2);
            ctx.lineTo(this.width / 2, -this.height / 2);
            ctx.lineTo(this.width * 0.2, -this.height * 0.1);
            ctx.lineTo(-this.width * 0.2, -this.height * 0.1);
            ctx.lineTo(-this.width / 2, -this.height / 2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            
            // Engine Glow
            ctx.fillStyle = '#ffea00';
            ctx.beginPath();
            ctx.arc(0, -this.height / 2, 4, 0, Math.PI * 2);
            ctx.fill();
        } 
        else if (this.type === 'STINGER') {
            // Stinger Shape (Model sayap lipat tajam mirip panah)
            ctx.beginPath();
            ctx.moveTo(0, this.height / 2);
            ctx.lineTo(this.width / 2, -this.height * 0.2);
            ctx.lineTo(this.width * 0.3, -this.height / 2);
            ctx.lineTo(0, -this.height * 0.15);
            ctx.lineTo(-this.width * 0.3, -this.height / 2);
            ctx.lineTo(-this.width / 2, -this.height * 0.2);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            
            // Detail Core
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -this.height * 0.1);
            ctx.stroke();
        }
        else if (this.type === 'BOSS') {
            // Boss Shape (Kapal induk besar dengan banyak detail & glow)
            ctx.beginPath();
            ctx.moveTo(0, this.height / 2); // Moncong utama
            ctx.lineTo(this.width * 0.2, this.height * 0.3);
            ctx.lineTo(this.width * 0.5, this.height * 0.1); // Sayap kanan luar
            ctx.lineTo(this.width * 0.45, -this.height * 0.4);
            ctx.lineTo(this.width * 0.15, -this.height * 0.3); // Core belakang
            ctx.lineTo(-this.width * 0.15, -this.height * 0.3);
            ctx.lineTo(-this.width * 0.45, -this.height * 0.4); // Sayap kiri luar
            ctx.lineTo(-this.width * 0.5, this.height * 0.1);
            ctx.lineTo(-this.width * 0.2, this.height * 0.3);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Core Energy Center Glow (Pulsing neon bar)
            let coreSize = 10 + Math.sin(gameFrame * 0.2) * 4;
            ctx.fillStyle = '#ffea00';
            ctx.shadowBlur = 15;
            ctx.shadowColor = '#ffea00';
            ctx.beginPath();
            ctx.arc(0, 0, coreSize, 0, Math.PI * 2);
            ctx.fill();

            // HP Bar di atas Boss
            ctx.restore(); // Butuh koordinat non-translated untuk gambar HUD Boss
            
            // Bar background
            ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
            ctx.fillRect(this.x - 50, this.y - this.height / 2 - 15, 100, 6);
            
            // Bar fill
            let hpPercent = this.hp / this.maxHp;
            ctx.fillStyle = '#9d00ff';
            ctx.shadowBlur = 8;
            ctx.shadowColor = '#9d00ff';
            ctx.fillRect(this.x - 50, this.y - this.height / 2 - 15, 100 * hpPercent, 6);
            ctx.shadowBlur = 0;
            return; // Kembalikan agar tidak memicu ctx.restore() ganda
        }

        ctx.restore();
    }
}

// --- LOGIKA SPAWNING & MANAJEMEN LEVEL ---
function handleSpawning() {
    if (bossActive) return; // Jangan spawn musuh biasa jika ada Boss

    gameFrame++;
    
    // Tingkatkan level kesulitan secara bertahap setiap 1500 frame
    if (gameFrame % 1500 === 0) {
        difficultyLevel++;
        enemySpawnRate = Math.max(45, enemySpawnRate - 15);
    }

    if (gameFrame - lastSpawnFrame >= enemySpawnRate) {
        lastSpawnFrame = gameFrame;
        
        let typeChance = Math.random();
        let enemyType = 'SCOUT';
        
        // Stinger mulai muncul setelah tingkat kesulitan meningkat atau skor bertambah
        if (typeChance > 0.65 || (difficultyLevel > 1 && typeChance > 0.4)) {
            enemyType = 'STINGER';
        }
        
        let x = Math.random() * (CANVAS_WIDTH - 60) + 30;
        let y = -40;
        
        enemies.push(new Enemy(x, y, enemyType));
    }

    // Trigger Boss Spawn secara berkala berdasarkan skor
    if (score >= scoreToNextBoss && !bossActive) {
        spawnBoss();
    }
}

function spawnBoss() {
    bossActive = true;
    sound.playExplosion(true); // Ledakan besar sebagai tanda
    
    // Bersihkan semua musuh kecil yang tersisa di layar
    enemies.forEach(enemy => {
        spawnExplosion(enemy.x, enemy.y, enemy.color, 10);
    });
    enemies = [];

    // Tambahkan Boss
    enemies.push(new Enemy(CANVAS_WIDTH / 2, -100, 'BOSS'));
}

// --- COLLISION DETECTION & POWER-UPS ---
function checkCollisions() {
    // 1. Peluru Player vs Musuh
    for (let l = lasers.length - 1; l >= 0; l--) {
        let laser = lasers[l];
        
        for (let e = enemies.length - 1; e >= 0; e--) {
            let enemy = enemies[e];
            
            if (rectCollision(laser, enemy)) {
                // Hapus laser
                lasers.splice(l, 1);
                
                // Kurangi HP musuh
                enemy.hp--;
                spawnExplosion(laser.x, laser.y, enemy.color, 4);
                
                if (enemy.hp <= 0) {
                    // Musuh meledak
                    sound.playExplosion(enemy.type === 'BOSS');
                    spawnExplosion(enemy.x, enemy.y, enemy.color, enemy.type === 'BOSS' ? 40 : 15);
                    
                    // Tambah skor dikali multiplier
                    addScore(enemy.scoreValue);
                    increaseMultiplier();
                    
                    // Kemungkinan jatuhkan Powerup (15% Scout, 25% Stinger, 100% Boss)
                    let dropChance = Math.random();
                    let triggerDrop = false;
                    
                    if (enemy.type === 'BOSS') {
                        triggerDrop = true;
                        bossActive = false;
                        scoreToNextBoss = score + 2500 + (difficultyLevel * 1000);
                    } else if (enemy.type === 'STINGER' && dropChance < 0.25) {
                        triggerDrop = true;
                    } else if (enemy.type === 'SCOUT' && dropChance < 0.12) {
                        triggerDrop = true;
                    }
                    
                    if (triggerDrop) {
                        powerups.push(new Powerup(enemy.x, enemy.y));
                    }
                    
                    enemies.splice(e, 1);
                }
                break; // Pecahkan loop enemy karena laser sudah hancur
            }
        }
    }

    // 2. Peluru Musuh vs Player
    for (let l = enemyLasers.length - 1; l >= 0; l--) {
        let laser = enemyLasers[l];
        
        if (rectCollision(laser, player)) {
            enemyLasers.splice(l, 1);
            player.takeDamage(15);
        }
    }

    // 3. Tabrakan Fisik Musuh vs Player
    for (let e = enemies.length - 1; e >= 0; e--) {
        let enemy = enemies[e];
        
        if (rectCollision(enemy, player)) {
            if (enemy.type === 'BOSS') {
                player.takeDamage(50);
            } else {
                player.takeDamage(25);
                spawnExplosion(enemy.x, enemy.y, enemy.color, 15);
                sound.playExplosion();
                enemies.splice(e, 1);
            }
        }
    }

    // 4. Player Ambil Power-up
    for (let p = powerups.length - 1; p >= 0; p--) {
        let pu = powerups[p];
        
        if (rectCollision(pu, player)) {
            player.activatePowerup(pu.type);
            powerups.splice(p, 1);
        }
    }
}

// Pembantu deteksi tabrakan kotak
function rectCollision(rect1, rect2) {
    return (
        rect1.x - rect1.width / 2 < rect2.x + rect2.width / 2 &&
        rect1.x + rect1.width / 2 > rect2.x - rect2.width / 2 &&
        rect1.y - rect1.height / 2 < rect2.y + rect2.height / 2 &&
        rect1.y + rect1.height / 2 > rect2.y - rect2.height / 2
    );
}

// --- SKORING & MULTIPLIER ---
function addScore(amount) {
    score += amount * multiplier;
    
    // Perbarui HUD skor dengan zero padding (contoh: 004800)
    const scoreVal = document.getElementById('score-val');
    if (scoreVal) {
        scoreVal.textContent = String(score).padStart(6, '0');
    }
}

function increaseMultiplier() {
    multiplierTimer = MULTIPLIER_MAX_TIME;
    
    if (multiplier < 5) {
        multiplier++;
        const multCont = document.getElementById('multiplier-container');
        const multVal = document.getElementById('multiplier-val');
        if (multCont && multVal) {
            multVal.textContent = `x${multiplier}`;
            multCont.classList.remove('hidden');
        }
    }
}

function resetMultiplier() {
    multiplier = 1;
    multiplierTimer = 0;
    const multCont = document.getElementById('multiplier-container');
    if (multCont) {
        multCont.classList.add('hidden');
    }
}

function handleMultiplierTimer() {
    if (multiplier > 1) {
        multiplierTimer--;
        if (multiplierTimer <= 0) {
            resetMultiplier();
        }
    }
}

// --- RENDER SCREEN BACKGROUND (PERSPECTIVE GRID) ---
function drawGrid() {
    // Efek grid Synthwave
    ctx.strokeStyle = 'rgba(157, 0, 255, 0.18)';
    ctx.lineWidth = 1.5;
    
    let horizon = 220; // Garis cakrawala
    
    // 1. Garis Horisontal Scrolling dengan efek Perspektif 3D
    // Menggerakkan offset grid ke bawah
    gridOffset += GRID_SPEED * (player && player.activePowerup === 'TIME' ? 0.4 : 1);
    if (gridOffset >= 1) {
        gridOffset = 0;
    }
    
    for (let i = 0; i < gridLines.length - 1; i++) {
        // Gabungkan nilai default garis dengan offset untuk animasi berjalan
        let currentPos = gridLines[i] + gridOffset * (gridLines[i+1] - gridLines[i]);
        
        // Ubah skala ke perspektif non-linear (membuat garis lebih rapat di atas horizon)
        let scalePos = Math.pow(currentPos, 2.8); 
        let y = horizon + scalePos * (CANVAS_HEIGHT - horizon);
        
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(CANVAS_WIDTH, y);
        ctx.stroke();
    }
    
    // 2. Garis Vertikal Konvergen (Menuju titik pusat di horizon)
    let totalLines = 14;
    let vanishX = CANVAS_WIDTH / 2;
    
    for (let i = 0; i <= totalLines; i++) {
        let bottomX = (i / totalLines) * CANVAS_WIDTH;
        
        // Garis miring yang menyebar dari tengah horizon ke bagian bawah layar
        ctx.beginPath();
        ctx.moveTo(vanishX, horizon);
        ctx.lineTo(bottomX, CANVAS_HEIGHT);
        ctx.stroke();
    }

    // 3. Garis Horizon Neon
    ctx.strokeStyle = '#ff007f';
    ctx.lineWidth = 3;
    ctx.shadowBlur = 10;
    ctx.shadowColor = '#ff007f';
    ctx.beginPath();
    ctx.moveTo(0, horizon);
    ctx.lineTo(CANVAS_WIDTH, horizon);
    ctx.stroke();
    ctx.shadowBlur = 0; // Reset
    
    // Gambar matahari neon terbenam retro (retro sun)
    drawRetroSun(vanishX, horizon - 5);
}

function drawRetroSun(cx, cy) {
    ctx.save();
    let radius = 65;
    
    // Clipping region untuk bagian atas cakrawala saja
    ctx.beginPath();
    ctx.rect(cx - radius - 10, cy - radius - 10, radius * 2 + 20, radius + 10);
    ctx.clip();
    
    // Sun Gradient
    let grad = ctx.createLinearGradient(cx, cy - radius, cx, cy);
    grad.addColorStop(0, '#ffea00'); // Kuning atas
    grad.addColorStop(0.5, '#ff007f'); // Pink tengah
    grad.addColorStop(1, '#9d00ff'); // Ungu bawah
    
    ctx.fillStyle = grad;
    ctx.shadowBlur = 20;
    ctx.shadowColor = '#ff007f';
    
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    
    // Retro sun horizontal lines striping (Garis potong khas synthwave)
    ctx.fillStyle = '#05050d'; // Warna background untuk menutupi/memotong matahari
    ctx.shadowBlur = 0;
    
    let numLines = 6;
    for (let i = 1; i <= numLines; i++) {
        let lineY = cy - (i * 9);
        let thickness = i * 1.5; // Semakin ke bawah garis potong semakin tebal
        ctx.fillRect(cx - radius - 5, lineY, radius * 2 + 10, thickness);
    }
    
    ctx.restore();
}

// --- UPDATE & RENDER UTAMA ---
function update() {
    if (currentGameState !== STATE.PLAYING) return;

    // 1. Spawning Musuh
    handleSpawning();

    // 2. Update Pemain
    player.update();

    // 3. Update Bintang-Bintang
    stars.forEach(star => star.update());

    // 4. Update Laser Player
    for (let i = lasers.length - 1; i >= 0; i--) {
        lasers[i].update();
        // Hapus laser jika keluar layar
        if (lasers[i].y < -20 || lasers[i].x < -20 || lasers[i].x > CANVAS_WIDTH + 20) {
            lasers.splice(i, 1);
        }
    }

    // 5. Update Musuh
    for (let i = enemies.length - 1; i >= 0; i--) {
        enemies[i].update();
        
        // Jika musuh lolos keluar layar bawah
        if (enemies[i].y > CANVAS_HEIGHT + 40) {
            if (enemies[i].type === 'BOSS') {
                bossActive = false;
                scoreToNextBoss = score + 2000;
            } else {
                // Lolosnya musuh mengurangi HP player sedikit
                player.takeDamage(5);
            }
            enemies.splice(i, 1);
        }
    }

    // 6. Update Laser Musuh
    for (let i = enemyLasers.length - 1; i >= 0; i--) {
        enemyLasers[i].update();
        if (enemyLasers[i].y > CANVAS_HEIGHT + 20) {
            enemyLasers.splice(i, 1);
        }
    }

    // 7. Update Power-up
    for (let i = powerups.length - 1; i >= 0; i--) {
        powerups[i].update();
        if (powerups[i].y > CANVAS_HEIGHT + 30) {
            powerups.splice(i, 1);
        }
    }

    // 8. Update Partikel
    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        if (particles[i].alpha <= 0) {
            particles.splice(i, 1);
        }
    }

    // 9. Sistem Multiplier Timer
    handleMultiplierTimer();

    // 10. Deteksi Tabrakan
    checkCollisions();
}

function render() {
    ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

    // Terapkan Efek Getaran Layar (Screen Shake)
    ctx.save();
    if (screenShake > 0.5) {
        let dx = (Math.random() - 0.5) * screenShake;
        let dy = (Math.random() - 0.5) * screenShake;
        ctx.translate(dx, dy);
        screenShake *= 0.88; // Reduksi getaran perlahan
    }

    // 1. Gambar Grid Latar Belakang
    drawGrid();

    // 2. Gambar Bintang
    stars.forEach(star => star.draw());

    // 3. Gambar Power-up
    powerups.forEach(pu => pu.draw());

    // 4. Gambar Peluru Pemain
    lasers.forEach(laser => laser.draw());

    // 5. Gambar Peluru Musuh
    enemyLasers.forEach(laser => laser.draw());

    // 6. Gambar Musuh
    enemies.forEach(enemy => enemy.draw());

    // 7. Gambar Partikel
    particles.forEach(p => p.draw());

    // 8. Gambar Pemain
    if (player && player.hp > 0) {
        player.draw();
    }

    ctx.restore(); // Lepas transformasi screen shake
}

// --- GAME LOOP ---
function gameLoop() {
    update();
    render();
    
    if (currentGameState === STATE.PLAYING) {
        requestAnimationFrame(gameLoop);
    }
}

// --- PENGENDALI DIALOG & MENU ---
function showOverlay(menuId) {
    // Sembunyikan semua overlay
    document.querySelectorAll('.overlay').forEach(el => el.classList.add('hidden'));
    
    // Tampilkan overlay target
    const overlay = document.getElementById(menuId);
    if (overlay) {
        overlay.classList.remove('hidden');
    }
}

function hideOverlays() {
    document.querySelectorAll('.overlay').forEach(el => el.classList.add('hidden'));
}

function initGame() {
    score = 0;
    multiplier = 1;
    difficultyLevel = 1;
    enemySpawnRate = 120;
    bossActive = false;
    scoreToNextBoss = 2000;
    gameFrame = 0;

    enemies = [];
    lasers = [];
    enemyLasers = [];
    powerups = [];
    particles = [];
    
    // Buat player baru
    player = new Player();
    player.updateHUD();
    player.deactivatePowerup();

    // Buat bintang acak
    stars = [];
    for(let i = 0; i < 40; i++) {
        stars.push(new Star());
    }

    // Reset UI skor
    document.getElementById('score-val').textContent = '000000';
    document.getElementById('multiplier-container').classList.add('hidden');
}

function startPlay() {
    sound.init();
    initGame();
    
    currentGameState = STATE.PLAYING;
    document.getElementById('hud').classList.remove('hidden');
    hideOverlays();
    
    sound.startBGM();
    gameLoop();
}

function pauseGame() {
    if (currentGameState !== STATE.PLAYING) return;
    
    currentGameState = STATE.PAUSED;
    sound.stopBGM();
    showOverlay('pause-menu');
}

function resumeGame() {
    if (currentGameState !== STATE.PAUSED) return;
    
    currentGameState = STATE.PLAYING;
    hideOverlays();
    sound.startBGM();
    gameLoop();
}

function triggerGameOver(reason) {
    currentGameState = STATE.GAMEOVER;
    sound.stopBGM();
    sound.playExplosion(true);
    
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('gameover-reason').textContent = reason;
    document.getElementById('final-score').textContent = score;
    
    // Periksa skor tertinggi
    let isNewHigh = checkHighScore(score);
    
    // Ambil skor tertinggi terbaru dari localstorage untuk ditampilkan
    let currentHigh = localStorage.getItem('neon_highscore') || 0;
    document.getElementById('best-score').textContent = currentHigh;
    
    if (isNewHigh) {
        document.getElementById('new-high-score-form').classList.remove('hidden');
        document.getElementById('player-name-input').value = '';
    } else {
        document.getElementById('new-high-score-form').classList.add('hidden');
    }
    
    showOverlay('gameover-menu');
}

// --- LOCAL STORAGE HIGHSCORE ---
function checkHighScore(score) {
    let list = getLeaderboard();
    
    // Jika data leaderboard kurang dari 5 atau skor masuk 5 besar
    if (list.length < 5 || score > list[list.length - 1].score) {
        return true;
    }
    return false;
}

function getLeaderboard() {
    let data = localStorage.getItem('neon_leaderboard');
    if (!data) return [];
    try {
        return JSON.parse(data).sort((a, b) => b.score - a.score);
    } catch(e) {
        return [];
    }
}

function saveScore(name, score) {
    let list = getLeaderboard();
    let date = new Date().toLocaleDateString('id-ID');
    
    list.push({ name: name || 'PILOT', score: score, date: date });
    list.sort((a, b) => b.score - a.score);
    list = list.slice(0, 5); // Simpan 5 teratas saja
    
    localStorage.setItem('neon_leaderboard', JSON.stringify(list));
    
    // Simpan highscore tunggal untuk display cepat
    let best = list[0] ? list[0].score : 0;
    localStorage.setItem('neon_highscore', best);
}

function populateLeaderboardTable() {
    let list = getLeaderboard();
    const tbody = document.getElementById('leaderboard-body');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    
    if (list.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align: center; color: rgba(255,255,255,0.4);">Belum ada skor tercatat</td></tr>`;
        return;
    }

    list.forEach((item, index) => {
        let row = document.createElement('tr');
        row.innerHTML = `
            <td>#${index + 1}</td>
            <td>${escapeHTML(item.name)}</td>
            <td>${item.score.toLocaleString('id-ID')}</td>
            <td>${item.date}</td>
        `;
        tbody.appendChild(row);
    });
}

function escapeHTML(str) {
    return str.replace(/[&<>'"]/g, 
        tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
}

// --- PENGENDALI EVENT / INPUT ---

// Keyboard Events
window.addEventListener('keydown', e => {
    if (e.key === ' ' || e.code === 'Space') {
        keys.Space = true;
        // Mencegah scrolling browser dengan spacebar
        if (currentGameState === STATE.PLAYING) e.preventDefault();
    }
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.a = true;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.d = true;
    
    // Pause Shortcut ESC / P
    if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (currentGameState === STATE.PLAYING) {
            pauseGame();
        } else if (currentGameState === STATE.PAUSED) {
            resumeGame();
        }
    }
});

window.addEventListener('keyup', e => {
    if (e.key === ' ' || e.code === 'Space') keys.Space = false;
    if (e.key === 'a' || e.key === 'A' || e.key === 'ArrowLeft') keys.a = false;
    if (e.key === 'd' || e.key === 'D' || e.key === 'ArrowRight') keys.d = false;
});

// Mouse/Touch Events pada Canvas
canvas.addEventListener('mousemove', e => {
    useMouseControl = true;
    let rect = canvas.getBoundingClientRect();
    // Konversi koordinat mouse sesuai ukuran internal canvas
    let clientX = e.clientX - rect.left;
    mouseX = (clientX / rect.width) * CANVAS_WIDTH;
});

canvas.addEventListener('mousedown', () => {
    isMouseDown = true;
    sound.init(); // Aktivasi AudioContext pada interaksi
});

window.addEventListener('mouseup', () => {
    isMouseDown = false;
});

// Touch controls untuk perangkat seluler
canvas.addEventListener('touchmove', e => {
    useMouseControl = true;
    if (e.touches.length > 0) {
        let rect = canvas.getBoundingClientRect();
        let clientX = e.touches[0].clientX - rect.left;
        mouseX = (clientX / rect.width) * CANVAS_WIDTH;
    }
    if (currentGameState === STATE.PLAYING) e.preventDefault();
}, { passive: false });

canvas.addEventListener('touchstart', e => {
    isMouseDown = true;
    sound.init();
    if (e.touches.length > 0) {
        let rect = canvas.getBoundingClientRect();
        let clientX = e.touches[0].clientX - rect.left;
        mouseX = (clientX / rect.width) * CANVAS_WIDTH;
    }
    if (currentGameState === STATE.PLAYING) e.preventDefault();
}, { passive: false });

canvas.addEventListener('touchend', () => {
    isMouseDown = false;
});


// --- KONEKSI TOMBOL DOM & INTERFACE ---

// Tombol Menu Utama
document.getElementById('btn-start').addEventListener('click', () => {
    startPlay();
});

document.getElementById('btn-instructions').addEventListener('click', () => {
    showOverlay('instructions-menu');
});

document.getElementById('btn-back-instructions').addEventListener('click', () => {
    showOverlay('main-menu');
});

document.getElementById('btn-leaderboard').addEventListener('click', () => {
    populateLeaderboardTable();
    showOverlay('leaderboard-menu');
});

document.getElementById('btn-back-leaderboard').addEventListener('click', () => {
    showOverlay('main-menu');
});

document.getElementById('btn-reset-leaderboard').addEventListener('click', () => {
    if (confirm('Apakah Anda yakin ingin menghapus data skor tertinggi?')) {
        localStorage.removeItem('neon_leaderboard');
        localStorage.removeItem('neon_highscore');
        populateLeaderboardTable();
    }
});

// Tombol HUD Pause
document.getElementById('btn-pause-game').addEventListener('click', () => {
    pauseGame();
});

// Tombol Menu Pause
document.getElementById('btn-resume').addEventListener('click', () => {
    resumeGame();
});

document.getElementById('btn-restart-pause').addEventListener('click', () => {
    startPlay();
});

document.getElementById('btn-quit-pause').addEventListener('click', () => {
    currentGameState = STATE.MENU;
    showOverlay('main-menu');
});

// Tombol Menu Game Over
document.getElementById('btn-restart-over').addEventListener('click', () => {
    startPlay();
});

document.getElementById('btn-quit-over').addEventListener('click', () => {
    currentGameState = STATE.MENU;
    showOverlay('main-menu');
});

// Submit Form Skor Tinggi Baru
document.getElementById('btn-submit-score').addEventListener('click', () => {
    const input = document.getElementById('player-name-input');
    const name = input.value.trim().toUpperCase() || 'PILOT';
    
    saveScore(name, score);
    
    // Sembunyikan form dan perbarui tampilan skor di menu game over
    document.getElementById('new-high-score-form').classList.add('hidden');
    
    let currentHigh = localStorage.getItem('neon_highscore') || 0;
    document.getElementById('best-score').textContent = currentHigh;
});

// Tampilkan menu utama saat halaman dimuat pertama kali
window.addEventListener('load', () => {
    // Inisialisasi awal bintang menu untuk visual latar belakang diam
    stars = [];
    for(let i = 0; i < 40; i++) {
        stars.push(new Star());
    }
    
    // Loop render pasif di menu utama (hanya menggambar background)
    function drawMenuBg() {
        if (currentGameState === STATE.MENU) {
            ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
            drawGrid();
            stars.forEach(star => {
                star.y += star.speed * 0.15; // Gerakan sangat lambat di menu
                if (star.y > CANVAS_HEIGHT) star.reset();
                star.draw();
            });
            requestAnimationFrame(drawMenuBg);
        }
    }
    
    // Set Highscore lokal tercepat
    if (!localStorage.getItem('neon_highscore')) {
        localStorage.setItem('neon_highscore', '0');
    }
    
    drawMenuBg();
});
