import Phaser from 'phaser';
import coverTexture from '../image/cover.png';

export interface SettlementStats {
    perfect: number;
    bad: number;
    miss: number;
}

export class SettlementScene extends Phaser.Scene {
    private stats: SettlementStats = { perfect: 0, bad: 0, miss: 0 };

    constructor() {
        super('SettlementScene');
    }

    preload() {
        this.load.image('cover', coverTexture);
    }

    init(data: SettlementStats) {
        this.stats = data;
    }

    create() {
        // 纯黑背景
        this.cameras.main.setBackgroundColor('#000000');

        const centerX = 400;

        // 创建小框框（容器）来放置cover - 位置偏上
        const coverBox = this.add.graphics();
        coverBox.lineStyle(2, 0x666666);
        coverBox.fillStyle(0x1a1a1a);
        // cover原图是160*120像素
        const boxWidth = 164;
        const boxHeight = 124;
        const boxX = centerX - boxWidth / 2;
        const boxY = 160;
        coverBox.fillRect(boxX, boxY, boxWidth, boxHeight);
        coverBox.strokeRect(boxX, boxY, boxWidth, boxHeight);

        // cover图片放在框框中央，保持160*120像素
        this.add.image(centerX, boxY + boxHeight / 2, 'cover').setDisplaySize(160, 120);

        // 三行统计文字 - 在框框下方
        const statsY = boxY + boxHeight + 50;

        // 使用像素风格字体
        const pixelFontStyle: Phaser.Types.GameObjects.Text.TextStyle = {
            fontSize: '20px',
            fontFamily: '"Courier New", Courier, monospace',
            fontStyle: 'bold',
            letterSpacing: 2
        };

        this.add.text(centerX, statsY, `PERFECT: ${this.stats.perfect}`, {
            ...pixelFontStyle,
            color: '#00ff00'
        }).setOrigin(0.5);

        this.add.text(centerX, statsY + 32, `BAD: ${this.stats.bad}`, {
            ...pixelFontStyle,
            color: '#ff8800'
        }).setOrigin(0.5);

        this.add.text(centerX, statsY + 64, `MISS: ${this.stats.miss}`, {
            ...pixelFontStyle,
            color: '#ff0000'
        }).setOrigin(0.5);

        // 评价文字 - 根据准度给出
        const evaluation = this.getEvaluation();
        this.add.text(centerX, statsY + 120, evaluation.text, {
            fontSize: '28px',
            fontFamily: '"Courier New", Courier, monospace',
            fontStyle: 'bold',
            color: evaluation.color,
            letterSpacing: 3
        }).setOrigin(0.5);

        // 提示重新开始
        this.add.text(centerX, statsY + 180, 'Press SPACE to restart', {
            fontSize: '16px',
            fontFamily: '"Courier New", Courier, monospace',
            color: '#888888',
            letterSpacing: 1
        }).setOrigin(0.5);

        // 按键检测 - 按space重新开始，使用事件监听
        this.input.keyboard!.on('keydown-SPACE', () => {
            this.scene.start('GameScene');
        });
    }

    private getEvaluation(): { text: string; color: string } {
        const total = this.stats.perfect + this.stats.bad + this.stats.miss;
        if (total === 0) {
            return { text: 'NO PLAY', color: '#888888' };
        }

        // 计算准度：perfect占比
        const accuracy = this.stats.perfect / total;

        if (accuracy >= 0.7) {
            return { text: 'EXCELLENT', color: '#00ff00' };
        } else if (accuracy >= 0.4) {
            return { text: 'AVERAGE', color: '#ff8800' };
        } else {
            return { text: 'NOT GOOD', color: '#ff0000' };
        }
    }
}