import Phaser from 'phaser';
import type { NoteData, HitResult } from '../types';

/**
 * 金属块移动路径配置
 * 坐标基于原始背景尺寸 160x120
 * 
 * 根据需求：
 * - 阶段 1: 从 (-19,58) 平移到 (3,47)
 * - 阶段 2: 从 (17,61) 平移到 (109,15)
 * - 阶段 3: 从 (121,28) 平移到 (159,9)
 * - 判定中心在 x=61（位于阶段2路径中间）
 */
const PATH_CONFIG = {
    SCALE: 5, // 缩放比例
    // 阶段 1: 入口动画
    stage1: {
        start: { x: -19, y: 58 },
        end: { x: 3, y: 47 }
    },
    // 阶段 2: 传送带移动（判定点 x=61 在此阶段中间）
    stage2: {
        start: { x: 17, y: 61 },
        end: { x: 109, y: 15 }
    },
    // 阶段 3: 出口/压制区
    stage3: {
        start: { x: 121, y: 28 },
        end: { x: 159, y: 9 }
    },
    // 判定中心 x 坐标
    judgeX: 61
};

/**
 * 阶段时长配置（拍数）
 * 阶段1: 1 拍
 * 阶段2: 4 拍
 * 阶段3: 2 拍
 */
const STAGE_DURATIONS = {
    stage1: 1,
    stage2: 4,
    stage3: 2
};

/**
 * 计算判定点在阶段2中的进度比例
 * 判定点 x=61，阶段2从 x=17 到 x=109
 */
const JUDGE_PROGRESS_IN_STAGE2 = (PATH_CONFIG.judgeX - PATH_CONFIG.stage2.start.x) / 
                                  (PATH_CONFIG.stage2.end.x - PATH_CONFIG.stage2.start.x); // ≈ 0.478

/**
 * 金属块视图状态
 */
type BlockState = 'moving' | 'judged' | 'destroyed';

/**
 * 金属块视图类
 * 负责金属块的三阶段移动和判定后图片切换
 * 
 * 时间线设计：
 * - 判定点 x=61 对应 note.beat (beatOffset = 0)
 * - 阶段2 占 4 拍，判定点在 progress ≈ 0.478 处
 * - 判定前：阶段1(1拍) + 阶段2前半(约1.91拍) = 约2.91拍
 * - 判定后：阶段2后半(约2.09拍) + 阶段3(2拍) = 约4.09拍
 */
export class MetalBlockView {
    private scene: Phaser.Scene;
    private note: NoteData;
    private scale: number;
    
    private sprite: Phaser.GameObjects.Image;
    private state: BlockState = 'moving';
    
    /** 判定中心的 x 坐标 (缩放后) */
    private judgeX: number;
    
    /** 判定前总时间（拍） */
    private timeBeforeJudge: number;
    
    /** 判定后总时间（拍） */
    private timeAfterJudge: number;
    
    /** 阶段2判定前的时间 */
    private stage2BeforeJudge: number;
    
    /** 阶段2判定后的时间 */
    private stage2AfterJudge: number;
    
    constructor(scene: Phaser.Scene, note: NoteData) {
        this.scene = scene;
        this.note = note;
        this.scale = PATH_CONFIG.SCALE;
        
        // 计算判定中心坐标
        this.judgeX = PATH_CONFIG.judgeX * this.scale;
        
        // 预计算时间常量
        this.stage2BeforeJudge = STAGE_DURATIONS.stage2 * JUDGE_PROGRESS_IN_STAGE2;
        this.stage2AfterJudge = STAGE_DURATIONS.stage2 * (1 - JUDGE_PROGRESS_IN_STAGE2);
        this.timeBeforeJudge = STAGE_DURATIONS.stage1 + this.stage2BeforeJudge;
        this.timeAfterJudge = this.stage2AfterJudge + STAGE_DURATIONS.stage3;
        
        // 创建金属块精灵，初始位置在阶段 1 起点
        const startX = PATH_CONFIG.stage1.start.x * this.scale;
        const startY = PATH_CONFIG.stage1.start.y * this.scale;
        
        this.sprite = scene.add.image(startX, startY, 'note');
        this.sprite.setOrigin(0, 0);
        this.sprite.setScale(this.scale);
        this.sprite.setDepth(5);
        
        console.log(`[MetalBlockView] Created note ${note.id}, judge at beat ${note.beat}, timeBeforeJudge=${this.timeBeforeJudge.toFixed(2)}`);
    }
    
    /**
     * 根据当前节拍更新金属块位置
     * @param currentBeat 当前节拍
     */
    public update(currentBeat: number): void {
        // 只有已销毁的金属块才停止更新
        if (this.state === 'destroyed') return;
        
        // beatOffset: 正数=判定前，负数=判定后，0=判定点
        const beatOffset = this.note.beat - currentBeat;
        
        let position: { x: number; y: number };
        
        if (beatOffset > this.timeBeforeJudge) {
            // 还在阶段1起点之前，不显示
            position = PATH_CONFIG.stage1.start;
        } else if (beatOffset > this.stage2BeforeJudge) {
            // 阶段 1: 判定前，从 stage1.start 到 stage1.end
            const elapsedInStage1 = this.timeBeforeJudge - beatOffset;
            const progress = elapsedInStage1 / STAGE_DURATIONS.stage1;
            position = this.interpolate(PATH_CONFIG.stage1.start, PATH_CONFIG.stage1.end, progress);
        } else if (beatOffset >= 0) {
            // 阶段 2 前半段: 判定前，从 stage2.start 到 x=61(判定点)
            const elapsedInStage2BeforeJudge = this.stage2BeforeJudge - beatOffset;
            const progress = JUDGE_PROGRESS_IN_STAGE2 * (elapsedInStage2BeforeJudge / this.stage2BeforeJudge);
            position = this.interpolate(PATH_CONFIG.stage2.start, PATH_CONFIG.stage2.end, progress);
        } else if (beatOffset >= -this.stage2AfterJudge) {
            // 阶段 2 后半段: 判定后，从 x=61(判定点) 到 stage2.end
            const elapsedInStage2AfterJudge = -beatOffset;
            const progress = JUDGE_PROGRESS_IN_STAGE2 + 
                             (1 - JUDGE_PROGRESS_IN_STAGE2) * (elapsedInStage2AfterJudge / this.stage2AfterJudge);
            position = this.interpolate(PATH_CONFIG.stage2.start, PATH_CONFIG.stage2.end, progress);
        } else if (beatOffset >= -this.timeAfterJudge) {
            // 阶段 3: 判定后，从 stage3.start 到 stage3.end
            const elapsedInStage3 = -beatOffset - this.stage2AfterJudge;
            const progress = elapsedInStage3 / STAGE_DURATIONS.stage3;
            position = this.interpolate(PATH_CONFIG.stage3.start, PATH_CONFIG.stage3.end, progress);
        } else {
            // 已过终点
            position = PATH_CONFIG.stage3.end;
        }
        
        // 更新精灵位置
        const screenX = position.x * this.scale;
        const screenY = position.y * this.scale;
        this.sprite.setPosition(screenX, screenY);
    }
    
    /**
     * 判定后切换图片
     * @param result 判定结果
     */
    public judge(result: HitResult): void {
        if (this.state !== 'moving') return;
        
        this.state = 'judged';
        
        // 根据判定结果切换图片
        let textureKey: string;
        switch (result) {
            case 'PERFECT':
                textureKey = 'perfect';
                break;
            case 'BAD_FAST':
                textureKey = 'bad_fast';
                break;
            case 'BAD_LATE':
                textureKey = 'bad_late';
                break;
            case 'MISS':
                textureKey = 'miss';
                break;
            default:
                return;
        }
        
        console.log(`[MetalBlockView] note ${this.note.id}: judged ${result}, switching to ${textureKey}`);
        this.sprite.setTexture(textureKey);
    }
    
    /**
     * 销毁金属块
     * @param withAnimation 是否播放动画
     */
    public destroy(withAnimation: boolean = false): void {
        if (this.state === 'destroyed') return;
        this.state = 'destroyed';
        
        console.log(`[MetalBlockView] note ${this.note.id}: destroying`);
        
        if (withAnimation) {
            this.scene.tweens.add({
                targets: this.sprite,
                alpha: 0,
                scale: this.scale * 0.5,
                duration: 200,
                onComplete: () => {
                    this.sprite.destroy();
                }
            });
        } else {
            this.sprite.destroy();
        }
    }
    
    /**
     * 获取判定前总时间（用于创建时机的判断）
     */
    public static get createTimeOffset(): number {
        const stage2BeforeJudge = STAGE_DURATIONS.stage2 * JUDGE_PROGRESS_IN_STAGE2;
        return STAGE_DURATIONS.stage1 + stage2BeforeJudge;
    }
    
    /**
     * 获取判定后总时间（用于销毁时机的判断）
     */
    public static get destroyTimeOffset(): number {
        const stage2AfterJudge = STAGE_DURATIONS.stage2 * (1 - JUDGE_PROGRESS_IN_STAGE2);
        return stage2AfterJudge + STAGE_DURATIONS.stage3;
    }
    
    /**
     * 获取当前 x 坐标 (缩放后)
     */
    public get x(): number {
        return this.sprite.x;
    }
    
    /**
     * 获取当前 y 坐标 (缩放后)
     */
    public get y(): number {
        return this.sprite.y;
    }
    
    /**
     * 获取判定中心 x 坐标
     */
    public get judgeCenterX(): number {
        return this.judgeX;
    }
    
    /**
     * 获取 note 数据
     */
    public get noteData(): NoteData {
        return this.note;
    }
    
    /**
     * 获取当前状态
     */
    public get currentState(): BlockState {
        return this.state;
    }
    
    /**
     * 设置可见性
     */
    public setVisible(visible: boolean): void {
        this.sprite.setVisible(visible);
    }
    
    /**
     * 线性插值
     */
    private interpolate(
        start: { x: number; y: number },
        end: { x: number; y: number },
        progress: number
    ): { x: number; y: number } {
        // 限制 progress 在 [0, 1] 范围内
        const clampedProgress = Math.max(0, Math.min(1, progress));
        return {
            x: Phaser.Math.Linear(start.x, end.x, clampedProgress),
            y: Phaser.Math.Linear(start.y, end.y, clampedProgress)
        };
    }
}