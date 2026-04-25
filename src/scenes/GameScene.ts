import Phaser from 'phaser';
import { Conductor } from '../core/Conductor';
import { level1 } from '../data/level1';
import type { HitResult } from '../types';
import { MetalBlockView } from '../views/MetalBlockView';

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
    private conductor!: Conductor;
    private audioCtx!: AudioContext;
    
    // UI 元素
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
    private obstruction2Image!: Phaser.GameObjects.Image;
    private isSpacePressed = false;
    
    // 存储活跃的金属块视图
    private activeMetalBlocks: Map<number, MetalBlockView> = new Map();
    private combo = 0;
    
    // 按键检测
    private spaceKey!: Phaser.Input.Keyboard.Key;

    constructor() {
        super('GameScene');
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
        this.hydraulicPress = this.add.image(57 * SCALE, 10 * SCALE, 'hydraulic_press').setOrigin(0, 0);
        this.hydraulicPress.setScale(SCALE);
        this.hydraulicPress.setDepth(10); // 液压机在上层
        
        // 按钮位置：左上角在(47,19)
        this.pressBtn = this.add.image(47 * SCALE, 19 * SCALE, 'press').setOrigin(0, 0);
        this.pressBtn.setScale(SCALE);
        this.pressBtn.setDepth(11);
        this.releaseBtn = this.add.image(47 * SCALE, 19 * SCALE, 'release').setOrigin(0, 0);
        this.releaseBtn.setScale(SCALE);
        this.releaseBtn.setDepth(11);
        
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
        this.hydraulicPress.setY(-120);
        this.hydraulicPress.setVisible(false);
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(false);
        this.partImage.setVisible(false);
        this.obstructionImage.setVisible(false);
        this.obstruction2Image.setVisible(false);

        // --- UI 绘制 ---
        this.cameras.main.setBackgroundColor('#1a1a24');
        
        this.feedbackText = this.add.text(400, 150, '', {
            fontSize: '32px', fontFamily: 'Courier', color: '#ffffff', fontStyle: 'bold'
        }).setOrigin(0.5);
        this.feedbackText.setDepth(20);

        // --- 输入绑定 ---
        // 使用 Phaser 的按键检测，在 update 中处理
        this.spaceKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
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
            y: -120,
            duration: 100,
            ease: 'Power2'
        });
        
        // 切换按钮可见性
        this.pressBtn.setVisible(false);
        this.releaseBtn.setVisible(true);
    }
    
    private handleHit() {
        const { result, note } = this.conductor.judgeHit();

        // 根据结果执行不同的反馈
        switch (result) {
            case 'PERFECT':
                this.showFeedback('PERFECT!', 0x00ff00);
                this.playSynthSound(880, 'sine', 0.1);
                if (note) {
                    this.judgeMetalBlock(note.id, 'PERFECT');
                }
                this.combo++;
                break;
                
            case 'BAD_FAST':
                this.showFeedback('BAD (FAST)', 0xffa500);
                this.playSynthSound(220, 'sawtooth', 0.1);
                if (note) {
                    this.judgeMetalBlock(note.id, 'BAD_FAST');
                }
                this.combo = 0;
                break;

            case 'BAD_LATE':
                this.showFeedback('BAD (LATE)', 0xffa500);
                this.playSynthSound(220, 'sawtooth', 0.1);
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
            this.showFeedback('MISS', 0xff0000);
            this.combo = 0;
            this.cameras.main.shake(100, 0.005);
            if (autoStatus.note) {
                this.judgeMetalBlock(autoStatus.note.id, 'MISS');
            }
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

    private start8BitBGM() {
        const audioCtx = this.audioCtx;
        
        const sequence = [261.63, 293.66, 329.63, 392.00]; 
        const noteLength = this.conductor.secPerBeat / 2;
        
        for (let i = 0; i < 64; i++) {
            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();
            
            osc.type = 'square'; 
            osc.frequency.value = sequence[i % sequence.length];
            
            const startTime = this.conductor.startTime + (i * noteLength);
            gain.gain.setValueAtTime(0.1, startTime);
            gain.gain.exponentialRampToValueAtTime(0.001, startTime + noteLength - 0.05);
            
            osc.connect(gain);
            gain.connect(audioCtx.destination);
            
            osc.start(startTime);
            osc.stop(startTime + noteLength);
        }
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
        this.start8BitBGM();
        this.feedbackText.setText('SYSTEM ONLINE');
    }
}