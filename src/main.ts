import Phaser from 'phaser';
import { GameScene } from './scenes/GameScene';
import { SettlementScene } from './scenes/SettlementScene';

const config: Phaser.Types.Core.GameConfig = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    parent: 'app',
    backgroundColor: '#1a1a24',
    scene: [GameScene, SettlementScene],
    pixelArt: true, // 启用像素艺术模式，避免插值模糊
    scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
    }
};

new Phaser.Game(config);