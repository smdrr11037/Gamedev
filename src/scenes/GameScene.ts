import Phaser from 'phaser';
import { Conductor } from '../core/Conductor';
import { level1 } from '../data/level1';
// import type { NoteData } from '../types';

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
    
    // 存储活跃的视觉零件
    private activeParts: Map<number, Phaser.GameObjects.Rectangle> = new Map();
    private combo = 0;
    constructor() {
        super('GameScene');
    }

    create() {
        this.audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
        this.conductor = new Conductor(level1, this.audioCtx);

        // --- UI 绘制 ---
        this.cameras.main.setBackgroundColor('#1a1a24');
        
        // 判定线 (组装核心)
        this.targetRing = this.add.circle(this.targetX, 300, 40);
        this.targetRing.setStrokeStyle(4, 0x00ffff);

        // 传送带引导线
        this.add.line(0, 0, this.targetX, 300, this.spawnX, 300, 0x555555).setOrigin(0);

        this.feedbackText = this.add.text(400, 150, 'PRESS SPACE TO START', {
            fontSize: '32px', fontFamily: 'Courier', color: '#ffffff', fontStyle: 'bold'
        }).setOrigin(0.5);

        // --- 输入绑定 ---
        this.input.keyboard!.on('keydown-SPACE', () => {
            if (!this.conductor.isPlaying) {
                this.startGame();
            } else {
                this.handleHit();
            }
        });
    }

    private handleHit() {
        // 无论是否击中，都有的“空挥”视觉效果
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
        this.conductor.start();
        this.start8BitBGM(); // 与 Conductor 绝对同步启动
        this.feedbackText.setText('SYSTEM ONLINE');
    }
}