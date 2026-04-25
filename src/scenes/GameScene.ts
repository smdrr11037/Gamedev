import Phaser from 'phaser';
import { Conductor } from '../core/Conductor';
import { level1 } from '../data/level1';
import type { NoteData } from '../types';

export class GameScene extends Phaser.Scene {
    private conductor!: Conductor;
    private audioCtx!: AudioContext;
    
    // 视觉配置
    private targetX = 200; // 击打判定区的 X 坐标
    private spawnX = 900;  // 零件生成的 X 坐标
    private leadTimeBeats = 3; // 零件提前几拍出现在屏幕上
    
    // UI 元素
    private targetRing!: Phaser.GameObjects.Arc;
    private feedbackText!: Phaser.GameObjects.Text;
    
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
    private isSpacePressed = false;
    
    // 存储活跃的视觉零件
    private activeParts: Map<number, Phaser.GameObjects.Rectangle> = new Map();
    private combo = 0;
    constructor() {
        super('GameScene');
    }

    preload() {
        // 加载封面和背景图片
        this.load.image('cover', 'src/image/cover.png');
        this.load.image('background', 'src/image/background.png');
        // 加载液压机和按钮图片
        this.load.image('hydraulic_press', 'src/image/hydraulic_press.png');
        this.load.image('press', 'src/image/press.png');
        this.load.image('release', 'src/image/release.png');
        // 加载 part 图片
        this.load.image('part', 'src/image/part.png');
        this.load.image('obstruction', 'src/image/obstruction.png');
    }

    create() {
        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.conductor = new Conductor(level1, this.audioCtx);

        // 创建封面图像（初始显示）
        this.coverImage = this.add.image(400, 300, 'cover');
        this.coverImage.setDisplaySize(800, 600);

        // 创建背景图像（初始隐藏）
        this.backgroundImage = this.add.image(400, 300, 'background');
        this.backgroundImage.setDisplaySize(800, 600);
        this.backgroundImage.setVisible(false);

        // --- 创建液压机和按钮 ---
        // 背景图片是 160*120，拉伸到 800*600，缩放比例是 5
        const SCALE = 5;
        
        // 液压机位置：按下space后，左上角在(57,10)
        // 初始位置：左下角在(57,26)，即Y坐标在 26 - 液压机高度 的位置
        // 液压机图片高度未知，我们用相对位置
        this.hydraulicPress = this.add.image(57 * SCALE, 10 * SCALE, 'hydraulic_press').setOrigin(0, 0);
        this.hydraulicPress.setScale(SCALE);
        
        // 按钮位置：左上角在(47,19)
        this.pressBtn = this.add.image(47 * SCALE, 19 * SCALE, 'press').setOrigin(0, 0);
        this.pressBtn.setScale(SCALE);
        this.releaseBtn = this.add.image(47 * SCALE, 19 * SCALE, 'release').setOrigin(0, 0);
        this.releaseBtn.setScale(SCALE);
        
        // part 位置：左上角在(62,0)，图层在 hydraulic_press 之上
        this.partImage = this.add.image(62 * SCALE, 0, 'part').setOrigin(0, 0);
        this.partImage.setScale(SCALE);
        // obstruction 位置：左上角在(62,0)，图层在 hydraulic_press 之上
        this.obstructionImage = this.add.image(18 * SCALE, 67 * SCALE, 'obstruction').setOrigin(0, 0);
        this.obstructionImage.setScale(SCALE);


        // 初始状态：液压机在上方（不可见），显示 release 按钮
        // 初始Y位置：液压机在背景上方，使其不可见（背景高度120*5=600）
        this.hydraulicPress.setY(-120); // 在背景上方外面
        this.hydraulicPress.setVisible(false);
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(false);
        this.partImage.setVisible(false); // part 仅在 background 可见时可见
        this.obstructionImage.setVisible(false); // part 仅在 background 可见时可见

        // --- UI 绘制 ---
        this.cameras.main.setBackgroundColor('#1a1a24');
        
        // 判定线 (组装核心)
        this.targetRing = this.add.circle(this.targetX, 300, 40);
        this.targetRing.setStrokeStyle(4, 0x00ffff);

        // 传送带引导线
        this.add.line(0, 0, this.targetX, 300, this.spawnX, 300, 0x555555).setOrigin(0);

        this.feedbackText = this.add.text(400, 150, '', {
            fontSize: '32px', fontFamily: 'Courier', color: '#ffffff', fontStyle: 'bold'
        }).setOrigin(0.5);

        // --- 输入绑定 ---
        this.input.keyboard!.on('keydown-SPACE', () => {
            if (!this.isGameStarted) {
                this.startGame();
            } else {
                this.handlePressSpace();
            }
        });
        
        this.input.keyboard!.on('keyup-SPACE', () => {
            if (this.isGameStarted && this.isSpacePressed) {
                this.handleReleaseSpace();
            }
        });
    }

    private handlePressSpace() {
        this.isSpacePressed = true;
        
        // 液压机下落动画 - 快速且有重力加速度感
        this.tweens.add({
            targets: this.hydraulicPress,
            y: 10 * 5, // 目标位置 (57,10)
            duration: 5,
            ease: 'Back.easeIn',
            easeParams: [2]
        });
        
        // 切换按钮可见性
        this.pressBtn.setVisible(true);
        this.releaseBtn.setVisible(false);
        
        // 调用原有的 hit 处理
        this.handleHit();
    }
    
    private handleReleaseSpace() {
        this.isSpacePressed = false;
        
        // 液压机上升动画 - 匀速上升
        this.tweens.add({
            targets: this.hydraulicPress,
            y: -120,
            duration: 100,
            ease: 'Power2'
        });
        
        // 切换按钮可见性
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(true);
    }
    
    private handleHit() {
        // 无论是否击中，都有的"空挥"视觉效果
        this.tweens.add({
            targets: this.targetRing,
            scale: 0.7,
            duration: 50,
            yoyo: true,
            ease: 'Cubic.easeOut'
        });

        const { result, note } = this.conductor.judgeHit();

        // 根据结果执行不同的反馈
        switch (result) {
            case 'PERFECT':
                this.showFeedback('PERFECT!', 0x00ff00);
                this.playSynthSound(880, 'sine', 0.1);
                if (note) this.destroyPartVisual(note.id, true);
                this.combo++;
                break;
                
            case 'GOOD':
                this.showFeedback('GOOD', 0xffff00);
                this.playSynthSound(440, 'sine', 0.1);
                if (note) this.destroyPartVisual(note.id, true);
                this.combo++;
                break;

            case 'BAD':
                this.showFeedback('BAD...', 0xffa500); // 橘色
                this.playSynthSound(220, 'sawtooth', 0.1);
                if (note) this.destroyPartVisual(note.id, false); // 虽然击中但表现较差
                this.combo = 0; // Bad 通常会断连
                break;

            case 'EMPTY':
                // 空挥：只播一个轻微的音效，不改变文字反馈，不影响 Combo
                this.playSynthSound(600, 'triangle', 0.05);
                break;
        }
    }

    update() {
        if (!this.conductor.isPlaying) return;

        // 1. 更新节拍引擎逻辑
        // 处理自动 MISS
        const autoStatus = this.conductor.update();
        if (autoStatus && autoStatus.result === 'MISS') {
            this.showFeedback('MISS', 0xff0000);
            this.combo = 0;
            this.cameras.main.shake(100, 0.005);
            if (autoStatus.note) {
                // 让错过的零件加速掉落并变红
                const part = this.activeParts.get(autoStatus.note.id);
                if (part) {
                    part.setFillStyle(0xff0000);
                    this.tweens.add({
                        targets: part,
                        y: 800,
                        angle: 180,
                        duration: 500,
                        onComplete: () => this.destroyPartVisual(autoStatus.note!.id, false)
                    });
                }
            }
        }

        const currentBeat = this.conductor.currentBeat;

        // 2. 调度视觉表现 (根据拍数生成和移动零件)
        for (const note of this.conductor.level.notes) {
            // 如果零件进入了可见范围 (提前 leadTimeBeats 拍显示)
            if (currentBeat >= note.beat - this.leadTimeBeats && currentBeat <= note.beat + 1) {
                
                let part = this.activeParts.get(note.id);
                
                // 初始化零件视觉
                if (!part) {
                    const color = note.type === 'ghost' ? 0xff00ff : 0xaaaaaa;
                    part = this.add.rectangle(this.spawnX, 300, 30, 30, color);
                    if (note.type === 'ghost') part.setAlpha(0.5); // 幽灵音符半透明
                    this.activeParts.set(note.id, part);
                }

                // 计算位置插值：非常核心的逻辑，保证零件到达靶心时，时间完全吻合
                const progress = 1 - ((note.beat - currentBeat) / this.leadTimeBeats);
                part.x = Phaser.Math.Linear(this.spawnX, this.targetX, progress);

                // 错过的零件掉落动画
                if (currentBeat > note.beat + 0.3) {
                    part.y += 5; 
                    part.rotation += 0.1;
                    if (part.y > 600) this.destroyPartVisual(note.id,false);
                }
            }
        }
    }

    private destroyPartVisual(id: number, isSuccess: boolean) {
        const part = this.activeParts.get(id);
        if (!part) return;

        if (isSuccess) {
            // 成功时：零件向中心收缩并消失
            this.tweens.add({
                targets: part,
                scale: 0,
                alpha: 0,
                x: this.targetX,
                duration: 100,
                onComplete: () => {
                    part.destroy();
                    this.activeParts.delete(id);
                }
            });
        } else {
            // 失败或 BAD 时：零件碎掉或变暗
            part.destroy();
            this.activeParts.delete(id);
        }
    }

    private showFeedback(text: string, color: number) {
        this.feedbackText.setText(text);
        this.feedbackText.setColor(`#${color.toString(16).padStart(6, '0')}`);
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
    // 在 GameScene.ts 或 Conductor.ts 中加入这个方法
private start8BitBGM() {
    const audioCtx = this.audioCtx;
    
    // 一段简单的 8-bit 旋律序列 (频率值)
    // 比如：C4, D4, E4, G4
    const sequence = [261.63, 293.66, 329.63, 392.00]; 
    const noteLength = this.conductor.secPerBeat / 2; // 八分音符
    
    // 调度未来 16 个小节的音乐
    for (let i = 0; i < 64; i++) {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        
        // 方波 (Square) 是 8-bit 音乐的灵魂
        osc.type = 'square'; 
        
        // 从序列中循环取音符
        osc.frequency.value = sequence[i % sequence.length];
        
        // 音量包络 (让每个音符有“滴滴滴”的断奏感)
        const startTime = this.conductor.startTime + (i * noteLength);
        gain.gain.setValueAtTime(0.1, startTime); // 音量不要太大，以免盖过打击音效
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + noteLength - 0.05);
        
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        
        osc.start(startTime);
        osc.stop(startTime + noteLength);
    }
    }

    // 在玩家第一次按下空格时调用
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
        
        this.conductor.start();
        this.start8BitBGM(); // 与 Conductor 绝对同步启动
        this.feedbackText.setText('SYSTEM ONLINE');
    }
}