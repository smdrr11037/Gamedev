import type { LevelData, NoteData, HitResult } from '../types';

export class Conductor {
    private audioCtx: AudioContext;
    public level: LevelData;
    
    public startTime: number = 0;
    public isPlaying: boolean = false;
    
    public secPerBeat: number;
    public currentBeat: number = 0;
    
    private unjudgedNotes: NoteData[];

    constructor(level: LevelData, audioCtx: AudioContext) {
        this.level = level;
        this.audioCtx = audioCtx;
        this.secPerBeat = 60 / level.bpm;
        // 复制一份谱面数据用于判定消耗
        this.unjudgedNotes = [...level.notes].sort((a, b) => a.beat - b.beat);
    }

    public start() {
        this.audioCtx.resume();
        this.startTime = this.audioCtx.currentTime + this.level.offset;
        this.isPlaying = true;
    }

    // 判定窗口 (单位：拍) - 根据 120BPM 换算：0.1 拍 ≈ 50ms
    private windows = {
        perfect: 0.1, // ±50ms
        good: 0.2,    // ±100ms
        bad: 0.35     // ±175ms
    };

    public update(): { result: HitResult, note?: NoteData } | null {
        if (!this.isPlaying || this.unjudgedNotes.length === 0) return null;

        const currentTime = this.audioCtx.currentTime;
        const elapsedTime = currentTime - this.startTime;
        this.currentBeat = elapsedTime / this.secPerBeat;

        // 自动判定 MISS：如果队列第一个音符已经超出了最宽的判定区 (badWindow)
        const nextNote = this.unjudgedNotes[0];
        if (this.currentBeat > nextNote.beat + this.windows.bad) {
            this.unjudgedNotes.shift(); // 从队列移除
            return { result: 'MISS', note: nextNote };
        }
        
        return null;
    }

    public judgeHit(): { result: HitResult, note?: NoteData } {
        if (!this.isPlaying) return { result: 'EMPTY' };

        // 如果没有音符了，直接算空挥
        if (this.unjudgedNotes.length === 0) return { result: 'EMPTY' };

        const nextNote = this.unjudgedNotes[0];
        const diff = Math.abs(this.currentBeat - nextNote.beat);

        // 按照从严到宽的顺序判定
        let result: HitResult = 'EMPTY';

        if (diff <= this.windows.perfect) {
            result = 'PERFECT';
        } else if (diff <= this.windows.good) {
            result = 'GOOD';
        } else if (diff <= this.windows.bad) {
            result = 'BAD';
        }

        // 如果在任何有效判定区内，则消耗掉这个音符
        if (result !== 'EMPTY') {
            this.unjudgedNotes.shift(); // 核心：每个音符只能判定一次
            return { result, note: nextNote };
        }

        return { result: 'EMPTY' };
    }
}