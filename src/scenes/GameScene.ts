import Phaser from 'phaser';
import { Conductor } from '../core/Conductor';
import { level1 } from '../data/level1';
import type { HitResult } from '../types';
import { MetalBlockView } from '../views/MetalBlockView';
import type { NoteData } from '../types';

// 导入图片资源 - Vite 会自动将小图片转换为 Base64 字符串
import coverTexture from '../image/cover.png';
import backgroundTexture from '../image/background.png';
import hydraulicPressTexture from '../image/hydraulic_press.png';
import pressTexture from '../image/press.png';
import releaseTexture from '../image/release.png';
import partTexture from '../image/part.png';
import obstructionTexture from '../image/obstruction.png';
import noteTexture from '../image/note.png';
import perfectTexture from '../image/perfect.png';
import badFastTexture from '../image/bad_fast.png';
import badLateTexture from '../image/bad_late.png';
import missTexture from '../image/miss.png';
import obstruction2Texture from '../image/obstruction2.png';

export class GameScene extends Phaser.Scene {
    private sparksEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;
    private conductor!: Conductor;
    private audioCtx!: AudioContext;
    
    // UI 元素
    private feedbackContainer!: Phaser.GameObjects.Container;
    private feedbackTextBottom!: Phaser.GameObjects.Text;
    private feedbackTextTop!: Phaser.GameObjects.Text;
    
    // 封面和背景
    private coverImage!: Phaser.GameObjects.Image;
    private backgroundImage!: Phaser.GameObjects.Image;
    private isGameStarted = false;
    
    // 液压机和按钮
    private hydraulicPress!: Phaser.GameObjects.Image;
    private pressBtn!: Phaser.GameObjects.Image;
    private releaseBtn!: Phaser.GameObjects.Image;
    private partImage!: Phaser.GameObjects.Image;
    private obstructionImage!: Phaser.GameObjects.Image;
    private obstruction2Image!: Phaser.GameObjects.Image;
    private isSpacePressed = false;
    
    // 存储活跃的金属块视图
    private activeMetalBlocks: Map<number, MetalBlockView> = new Map();
    private combo = 0;
    
    // 按键检测
    private spaceKey!: Phaser.Input.Keyboard.Key;
    private escKey!: Phaser.Input.Keyboard.Key;

    // 统计信息
    private stats = { perfect: 0, bad: 0, miss: 0 };

    // 是否已触发结束
    private hasEnded = false;

    // 暂停状态
    private isPaused = false;
    private pauseOverlay!: Phaser.GameObjects.Graphics;
    private pauseText!: Phaser.GameObjects.Text;

    constructor() {
        super('GameScene');
    }

    init() {
        // 重置游戏状态
        this.isGameStarted = false;
        this.isSpacePressed = false;
        this.hasEnded = false;
        this.combo = 0;
        this.stats = { perfect: 0, bad: 0, miss: 0 };
        this.activeMetalBlocks.clear();
    }

    preload() {
        // 使用导入的 Base64 字符串加载图片
        // 封面和背景
        this.load.image('cover', coverTexture);
        this.load.image('background', backgroundTexture);
        // 液压机和按钮
        this.load.image('hydraulic_press', hydraulicPressTexture);
        this.load.image('press', pressTexture);
        this.load.image('release', releaseTexture);
        // part 和 obstruction
        this.load.image('part', partTexture);
        this.load.image('obstruction', obstructionTexture);
        // 金属块相关图片
        this.load.image('note', noteTexture);
        this.load.image('perfect', perfectTexture);
        this.load.image('bad_fast', badFastTexture);
        this.load.image('bad_late', badLateTexture);
        this.load.image('miss', missTexture);
        // obstruction2
        this.load.image('obstruction2', obstruction2Texture);
    }

    create() {
        // 清除所有现有子对象（当场景重新开始时）
        this.children.removeAll();

        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.conductor = new Conductor(level1, this.audioCtx);

        // 创建封面图像（初始显示）
        this.coverImage = this.add.image(400, 300, 'cover');
        this.coverImage.setDisplaySize(800, 600);
        this.coverImage.setVisible(true);

        // 创建背景图像（初始隐藏）
        this.backgroundImage = this.add.image(400, 300, 'background');
        this.backgroundImage.setDisplaySize(800, 600);
        this.backgroundImage.setVisible(false);

        // --- 创建液压机和按钮 ---
        // 背景图片是 160*120，拉伸到 800*600，缩放比例是 5
        const SCALE = 5;
        
        // 按钮位置：左上角在(47,19)
        this.pressBtn = this.add.image(47 * SCALE, 19 * SCALE, 'press').setOrigin(0, 0);
        this.pressBtn.setScale(SCALE);
        this.pressBtn.setDepth(11);
        this.releaseBtn = this.add.image(47 * SCALE, 19 * SCALE, 'release').setOrigin(0, 0);
        this.releaseBtn.setScale(SCALE);
        this.releaseBtn.setDepth(11);

        // 液压机位置：按下space后，左上角在(57,10)
        this.hydraulicPress = this.add.image(57 * SCALE, 10 * SCALE, 'hydraulic_press').setOrigin(0, 0);
        this.hydraulicPress.setScale(SCALE);
        this.hydraulicPress.setDepth(10); // 液压机在上层
        
        // part 位置：左上角在(62,0)，图层在 hydraulic_press 之上
        this.partImage = this.add.image(62 * SCALE, 0, 'part').setOrigin(0, 0);
        this.partImage.setScale(SCALE);
        this.partImage.setDepth(12);
        // obstruction 位置
        this.obstructionImage = this.add.image(18 * SCALE, 67 * SCALE, 'obstruction').setOrigin(0, 0);
        this.obstructionImage.setScale(SCALE);
        this.obstructionImage.setDepth(12);
        // obstruction2 位置：左上角在 (120, 37)
        this.obstruction2Image = this.add.image(120 * SCALE, 37 * SCALE, 'obstruction2').setOrigin(0, 0);
        this.obstruction2Image.setScale(SCALE);
        this.obstruction2Image.setDepth(12);

        // 初始状态：液压机在上方（不可见），显示 release 按钮
        this.hydraulicPress.setY(-130);
        this.hydraulicPress.setVisible(false);
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(false);
        this.partImage.setVisible(false);
        this.obstructionImage.setVisible(false);
        this.obstruction2Image.setVisible(false);


        // 1. 动态生成一个 8x8 的像素火花
        const graphics = this.add.graphics();

        // 画外圈（暗橙色）
        graphics.fillStyle(0xff6600, 0.8);
        graphics.fillRect(0, 0, 8, 8);

        // 画内圈（亮黄色）
        graphics.fillStyle(0xffcc00, 1);
        graphics.fillRect(2, 2, 4, 4);

        // 画核心（纯白色，体现极高温度）
        graphics.fillStyle(0xffffff, 1);
        graphics.fillRect(3, 3, 2, 2);

        // 保存为 'spark' 纹理
        graphics.generateTexture('spark', 8, 8);
        graphics.destroy();

        // 继续初始化你的其他逻辑...
        this.initSparksEmitter();
        // --- UI 绘制 ---
        this.cameras.main.setBackgroundColor('#1a1a24');
        
        // 1. 底层文本：负责【外圈白色】粗描边
        this.feedbackTextBottom = this.add.text(0, 0, '', {
            fontSize: '32px', 
            fontFamily: '"Courier New", Courier, monospace', 
            fontStyle: 'bold',
            stroke: '#ffffff',    // 外圈描边颜色：白色
            strokeThickness: 12   // 厚度必须大于顶层描边，多出来的部分就是外圈
        }).setOrigin(0.5);

        // 2. 顶层文本：负责【内圈黑色】描边 和 【核心颜色】
        this.feedbackTextTop = this.add.text(0, 0, '', {
            fontSize: '32px', 
            fontFamily: '"Courier New", Courier, monospace', 
            fontStyle: 'bold',
            color: '#ffffff',     // 核心颜色初始值
            stroke: '#000000',    // 内圈描边颜色：黑色
            strokeThickness: 6    // 适中的厚度
        }).setOrigin(0.5);

        // 3. 将两个文本放入一个容器中，统一管理坐标 (400, 150)
        // 注意数组顺序：先放 bottom，再放 top
        this.feedbackContainer = this.add.container(400, 150, [
            this.feedbackTextBottom, 
            this.feedbackTextTop
        ]);

        // 默认隐藏，等打出判定时再显示
        this.feedbackContainer.setVisible(false);

        // --- 输入绑定 ---
        // 使用 Phaser 的按键检测，在 update 中处理
        this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
        this.escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

        // --- 暂停界面（初始隐藏）---
        this.pauseOverlay = this.add.graphics();
        this.pauseOverlay.fillStyle(0x000000, 0.7);
        this.pauseOverlay.fillRect(0, 0, 800, 600);
        this.pauseOverlay.setDepth(100);
        this.pauseOverlay.setVisible(false);

        this.pauseText = this.add.text(400, 300, 'PAUSED\nPress SPACE to continue', {
            fontSize: '32px',
            fontFamily: '"Courier New", Courier, monospace',
            color: '#ffffff',
            fontStyle: 'bold',
            align: 'center',
            letterSpacing: 2
        }).setOrigin(0.5).setDepth(101);
        this.pauseText.setVisible(false);
    }

    private initSparksEmitter() {
        this.sparksEmitter = this.add.particles(0, 0, 'spark', {
            emitting: false,
            // 【爆发力】提高初速度，范围拉大，展现出金属被猛烈砸击的张力
            speed: { min: 400, max: 800 }, 
            
            // 【方向】假设液压机是从上往下砸，火花应该主要向水平两侧和斜上方飞溅
            // 如果是全向爆炸，用 0-360；如果是向上半圆，用 180-360
            angle: { min: 180, max: 360 }, 
            
            gravityY: 1500, // 更强的重力，让火花迅速落地
            
            // 【形变】出生时稍微放大，然后迅速缩减到 0
            scale: { start: 1.5, end: 0 }, 
            
            // 【材质感】加入透明度渐变，模拟火花迅速冷却熄灭
            alpha: { start: 1, end: 0 },
            
            lifespan: { min: 150, max: 400 },
            
            // 【色彩】让粒子在生命周期内从黄变红，最后变暗
            tint: [ 0xffffff, 0xffcc00, 0xff3300 ], 
            
            // 如果你的游戏背景是浅色，注释掉下面这行；如果是深色背景，务必保留，它会让火花极其明亮！
            blendMode: 'ADD', 
        });

        this.sparksEmitter.setDepth(100); 
    }
    private handlePressSpace() {
        // 如果已经按住按键，不重复触发判定
        if (this.isSpacePressed) {
            return;
        }
        
        this.isSpacePressed = true;
        
        // 液压机下落动画
        this.tweens.add({
            targets: this.hydraulicPress,
            y: 10 * 5,
            duration: 5,
            ease: 'Back.easeIn',
            easeParams: [2]
        });
        
        // 切换按钮可见性
        this.pressBtn.setVisible(true);
        this.releaseBtn.setVisible(false);
        
        // 调用判定处理（只在按下的瞬间触发）
        this.handleHit();
    }
    
    private handleReleaseSpace() {
        this.isSpacePressed = false;
        
        // 液压机上升动画
        this.tweens.add({
            targets: this.hydraulicPress,
            y: -130,
            duration: 100,
            ease: 'Power2'
        });
        
        // 切换按钮可见性
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(true);
    }

    /**
     * @param pitchMultiplier 音高调节
     * @param volume 音量控制 (0.0 到 1.0)，默认调小到 0.4
     */
    public playMetalHit(audioCtx: AudioContext, startTime: number, pitchMultiplier: number = 1, volume: number = 0.2) {
        const gainNode = audioCtx.createGain();
        gainNode.connect(audioCtx.destination);

        // 【修改点 1】不再固定使用 1.0，而是使用传入的 volume 参数
        gainNode.gain.setValueAtTime(volume, startTime); 
        
        // 【修改点 2】指数衰减的终点保持为一个极小值。
        // 注意：如果是 0.4 的音量，衰减到 0.001 听起来可能会比 1.0 衰减得“更快”，你可以适当调整衰减时间
        gainNode.gain.exponentialRampToValueAtTime(0.001, startTime + 0.15);

        const baseFreq = 600 * pitchMultiplier;
        const metallicFrequencies = [
            baseFreq, 
            baseFreq * 1.618, 
            baseFreq * 2.718  
        ];

        metallicFrequencies.forEach(freq => {
            const osc = audioCtx.createOscillator();
            osc.type = 'square'; 
            osc.frequency.setValueAtTime(freq, startTime);
            osc.connect(gainNode);
            
            osc.start(startTime);
            osc.stop(startTime + 0.15); 
        });
    }

    private handleHit() {
        const { result, note } = this.conductor.judgeHit();
        const SCALE=5;

        // 根据结果执行不同的反馈
        switch (result) {
            case 'PERFECT':
                this.stats.perfect++;
                this.showFeedback('PERFECT!', 0xf9d263);
                // this.playSynthSound(880, 'sine', 0.1);
                this.playMetalHit(this.audioCtx, this.audioCtx.currentTime, 1.5);
                this.cameras.main.shake(50, 0.002);
                this.sparksEmitter.emitParticleAt(70 * SCALE, 64 * SCALE, 40);
                if (note) {
                    this.judgeMetalBlock(note.id, 'PERFECT');
                }
                this.combo++;
                break;
                
            case 'BAD_FAST':
                this.stats.bad++;
                this.showFeedback('BAD (FAST)', 0xff9c43);
                this.playSynthSound(220, 'sawtooth', 0.1);
                this.sparksEmitter.emitParticleAt(70 * SCALE, 64 * SCALE, 10);
                if (note) {
                    this.judgeMetalBlock(note.id, 'BAD_FAST');
                }
                this.combo = 0;
                break;

            case 'BAD_LATE':
                this.stats.bad++;
                this.showFeedback('BAD (LATE)', 0xff9c43);
                this.playSynthSound(220, 'sawtooth', 0.1);
                this.sparksEmitter.emitParticleAt(70 * SCALE, 64 * SCALE, 10);

                if (note) {
                    this.judgeMetalBlock(note.id, 'BAD_LATE');
                }
                this.combo = 0;
                break;

            case 'EMPTY':
                // 空挥：只播一个轻微的音效
                this.playSynthSound(600, 'triangle', 0.05);
                break;
        }
    }

    update() {
        // 0. 按键检测 - 使用 JustDown 只在按下的瞬间触发一次
        if (!this.isGameStarted) {
            if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
                this.startGame();
            }
            return;
        }

        // 暂停/继续检测
        if (Phaser.Input.Keyboard.JustDown(this.escKey) && !this.isPaused) {
            this.pauseGame();
            return;
        }

        if (this.isPaused) {
            if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
                this.resumeGame();
            }
            return;
        }
        
        // 检测按下瞬间
        if (Phaser.Input.Keyboard.JustDown(this.spaceKey)) {
            this.handlePressSpace();
        }
        
        // 检测松开瞬间
        if (Phaser.Input.Keyboard.JustUp(this.spaceKey)) {
            this.handleReleaseSpace();
        }

        if (!this.conductor.isPlaying) return;

        // 1. 更新节拍引擎逻辑
        const autoStatus = this.conductor.update();
        if (autoStatus && autoStatus.result === 'MISS') {
            this.stats.miss++;
            this.showFeedback('MISS', 0xb1b1b1);
            this.combo = 0;
            // this.cameras.main.shake(100, 0.005);
            if (autoStatus.note) {
                this.judgeMetalBlock(autoStatus.note.id, 'MISS');
            }
        }

        // 检测音乐是否结束
        if (autoStatus && autoStatus.result === 'ENDED' && !this.hasEnded) {
            this.hasEnded = true;
            // 延迟2秒后进入结算界面
            this.time.delayedCall(2000, () => {
                this.scene.start('SettlementScene', this.stats);
            });
        }

        const currentBeat = this.conductor.currentBeat;

        // 2. 调度金属块视图
        // 使用 MetalBlockView 的静态方法获取精确的时间偏移
        const createTimeOffset = MetalBlockView.createTimeOffset;
        const destroyTimeOffset = MetalBlockView.destroyTimeOffset;
        
        for (const note of this.conductor.level.notes) {
            let metalBlock = this.activeMetalBlocks.get(note.id);
            
            // 检查金属块是否在可见范围内
            // 从判定前 createTimeOffset 拍开始显示，到判定后 destroyTimeOffset 拍结束
            if (currentBeat >= note.beat - createTimeOffset && currentBeat <= note.beat + destroyTimeOffset) {
                // 初始化金属块视图
                if (!metalBlock) {
                    console.log(`Creating MetalBlock for note ${note.id} at beat ${note.beat}, currentBeat=${currentBeat.toFixed(2)}`);
                    metalBlock = new MetalBlockView(this, note);
                    this.activeMetalBlocks.set(note.id, metalBlock);
                }
                
                // 更新位置
                metalBlock.update(currentBeat);
            } else if (metalBlock && currentBeat > note.beat + destroyTimeOffset) {
                // 超出时间范围，销毁金属块
                metalBlock.destroy(false);
            }
        }

        // 3. 清理已销毁的金属块
        for (const [id, block] of this.activeMetalBlocks) {
            if (block.currentState === 'destroyed') {
                this.activeMetalBlocks.delete(id);
            }
        }
    }

    /**
     * 判定金属块，切换图片
     */
    private judgeMetalBlock(id: number, result: HitResult) {
        const metalBlock = this.activeMetalBlocks.get(id);
        if (metalBlock) {
            metalBlock.judge(result);
            // 不在这里销毁，让金属块继续移动直到超出范围
            // 销毁逻辑在 update() 中根据 destroyTimeOffset 自动处理
        }
    }

    private showFeedback(text: string, color: number) {
        // 确保容器可见
        this.feedbackContainer.setVisible(true);

        // 同步更新两层文本的字符串
        this.feedbackTextBottom.setText(text);
        this.feedbackTextTop.setText(text);

        // 只修改顶层文字的核心颜色
        this.feedbackTextTop.setColor(`#${color.toString(16).padStart(6, '0')}`);

        // 【Juice 增强】既然放进容器了，顺便加个超棒的“弹性弹出”动画吧！
        this.feedbackContainer.setScale(1.5);
        this.tweens.killTweensOf(this.feedbackContainer); // 打断上次还没播完的动画
        this.tweens.add({
            targets: this.feedbackContainer,
            scale: 1,
            duration: 250,
            ease: 'Back.easeOut', // 带有回弹效果的缓动曲线，极具机械打击感
        });
    }

    // 纯代码音效合成器
    private playSynthSound(freq: number, type: OscillatorType, duration: number) {
        const osc = this.audioCtx.createOscillator();
        const gain = this.audioCtx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
        gain.gain.setValueAtTime(0.5, this.audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + duration);
        osc.connect(gain);
        gain.connect(this.audioCtx.destination);
        osc.start();
        osc.stop(this.audioCtx.currentTime + duration);
    }

    // private start8BitBGM() {
    //     const audioCtx = this.audioCtx;
        
    //     const sequence = [261.63, 293.66, 329.63, 392.00]; 
    //     const noteLength = this.conductor.secPerBeat / 2;
        
    //     for (let i = 0; i < 64; i++) {
    //         const osc = audioCtx.createOscillator();
    //         const gain = audioCtx.createGain();
            
    //         osc.type = 'square'; 
    //         osc.frequency.value = sequence[i % sequence.length];
            
    //         const startTime = this.conductor.startTime + (i * noteLength);
    //         gain.gain.setValueAtTime(0.1, startTime);
    //         gain.gain.exponentialRampToValueAtTime(0.001, startTime + noteLength - 0.05);
            
    //         osc.connect(gain);
    //         gain.connect(audioCtx.destination);
            
    //         osc.start(startTime);
    //         osc.stop(startTime + noteLength);
    //     }
    // }
private start8BitBGM(notesData: NoteData[]) {
        const audioCtx = this.audioCtx;
        const start = this.conductor.startTime;
        const secPerBeat = this.conductor.secPerBeat; 

        const midiToFreq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

        // ✨ 关键改进 1：动态获取整首歌的最后一拍，用于精准收尾
        const endBeat = notesData[notesData.length - 1].beat;

        const playSynth = (beat: number, midi: number, durBeats: number, vol: number, type: OscillatorType, attack = 0.02) => {
            const time = start + beat * secPerBeat;
            const dur = durBeats * secPerBeat;
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            osc.type = type;
            osc.frequency.value = midiToFreq(midi);
            gain.gain.setValueAtTime(0, time);
            gain.gain.linearRampToValueAtTime(vol, time + attack);
            gain.gain.exponentialRampToValueAtTime(0.001, time + dur - 0.01);
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(time); osc.stop(time + dur);
        };

        // --- 1. 节奏轨 (底鼓)：到达最后一拍时戛然而止 ---
        for (let b = 0; b < endBeat; b += 1) {
            if (b % 4 === 0 || b % 4 === 2.5) { 
                const t = start + b * secPerBeat;
                const osc = audioCtx.createOscillator();
                const gain = audioCtx.createGain();
                osc.frequency.setValueAtTime(250, t);
                osc.frequency.exponentialRampToValueAtTime(40, t + 0.15);
                gain.gain.setValueAtTime(1.5, t); 
                gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
                osc.connect(gain); gain.connect(audioCtx.destination);
                osc.start(t); osc.stop(t + 0.2);
            }
        }

        // --- 2. 贝斯与氛围轨：精准的收尾控制 ---
        const bassPattern = [36, 43, 36, 41]; 
        const arpPattern = [60, 64, 67, 72, 67, 64]; 
        for (let b = 0; b < endBeat; b += 0.5) {
            // 贝斯：一直播放到最后一拍
            if (b % 1 === 0) {
                playSynth(b, bassPattern[Math.floor(b / 4) % 4], 0.8, 0.3, 'triangle');
            }
            // 琶音：在结束前 8 拍 (beat 104) 提前掐断！制造暴风雨前的宁静，让最后的砸击更有力
            if (b >= 16 && b < endBeat - 8) {
                playSynth(b, arpPattern[Math.floor(b * 4) % 6] + 12, 0.12, 0.1, 'sine');
            }
        }

        // --- 3. ✨ 关键改进 2：专用的“重物坠落”提示音 ---
        const playDropCue = (beat: number) => {
            const time = start + beat * secPerBeat;
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            
            // 使用三角波，并让频率在 0.1秒 内快速下滑，产生“咚”的闷响
            osc.type = 'triangle'; 
            osc.frequency.setValueAtTime(300, time);
            osc.frequency.exponentialRampToValueAtTime(80, time + 0.1); 
            
            gain.gain.setValueAtTime(1, time); // 音量适中，不抢戏
            gain.gain.exponentialRampToValueAtTime(0.001, time + 0.15);
            
            osc.connect(gain); gain.connect(audioCtx.destination);
            osc.start(time); osc.stop(time + 0.15);
        };

        // --- 4. 判定音轨与收尾特效 ---
        notesData.forEach(note => {
            // 提示音：保持之前的重物坠落感
            playDropCue(note.beat - 2);
            
            const isLastNote = note.beat === endBeat;
            
            if (isLastNote) {
                // ✨ 舒缓收尾：高八度的清脆正弦波和弦
                const time = start + note.beat * secPerBeat;
                
                // 将基础音高拔高 2 个八度 (48 + 24 = 72，即 C5)
                const baseMidi = note.midi + 12; 
                
                // 构成一个分布更宽广的梦幻和弦：根音、纯五度、高八度、高八度的大三度
                // 对应音高大概是 C5, G5, C6, E6
                const chordMidis = [baseMidi, baseMidi + 7, baseMidi + 12, baseMidi + 16]; 
                
                chordMidis.forEach((midi, index) => {
                    const osc = audioCtx.createOscillator();
                    const gain = audioCtx.createGain();
                    
                    osc.type = 'sine'; 
                    osc.frequency.value = midiToFreq(midi);
                    
                    // 依然保留竖琴拨弦的错开发声感
                    const delay = index * 0.08; // 稍微拉长了一点拨弦间隔，更舒缓
                    
                    gain.gain.setValueAtTime(0, time + delay);
                    // 高音穿透力强，所以最高音量稍微调低一点到 0.15
                    gain.gain.linearRampToValueAtTime(0.05, time + delay + 0.1); 
                    gain.gain.exponentialRampToValueAtTime(0.0001, time + delay + 4.0); 
                    
                    osc.connect(gain); gain.connect(audioCtx.destination);
                    osc.start(time + delay); osc.stop(time + delay + 4.5);
                });
            } else {
                // 正常的 Hit 判定音 (保持原有的机械感)
                const hitType = note.type === 'ghost' ? 'sawtooth' : 'square';
                playSynth(note.beat, note.midi, 0.5, 0.1, hitType, 0.01);
            }
        });
    }

    private startGame() {
        this.isGameStarted = true;
        
        // 隐藏封面，显示背景
        this.coverImage.setVisible(false);
        this.backgroundImage.setVisible(true);
        // 这三个部件仅在 background 可见时可见
        this.hydraulicPress.setVisible(true);
        this.releaseBtn.setVisible(true);
        this.partImage.setVisible(true);
        this.obstructionImage.setVisible(true);
        this.obstruction2Image.setVisible(true);
        
        this.conductor.start();
        this.start8BitBGM(level1.notes);
    }

    private pauseGame() {
        this.isPaused = true;
        this.pauseOverlay.setVisible(true);
        this.pauseText.setVisible(true);
        // 暂停音频上下文
        this.audioCtx.suspend();
    }

    private resumeGame() {
        this.isPaused = false;
        this.pauseOverlay.setVisible(false);
        this.pauseText.setVisible(false);
        // 恢复音频上下文
        this.audioCtx.resume();
    }
}
