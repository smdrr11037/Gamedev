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
        perfect: 0.15, // ±25ms
        bad: 0.5      // ±75ms
    };

    public update(): { result: HitResult, note?: NoteData } | null {
        if (!this.isPlaying) return null;

        const currentTime = this.audioCtx.currentTime;
        const elapsedTime = currentTime - this.startTime;
        this.currentBeat = elapsedTime / this.secPerBeat;

        // 自动判定 MISS：如果队列第一个音符已经超出了最宽的判定区 (badWindow)
        if (this.unjudgedNotes.length > 0) {
            const nextNote = this.unjudgedNotes[0];
            if (this.currentBeat > nextNote.beat + this.windows.bad) {
                this.unjudgedNotes.shift(); // 从队列移除
                return { result: 'MISS', note: nextNote };
            }
        }
        
        // 检查音乐是否已结束（所有音符都已判定完，且超出了最后一个音符的判定窗口）
        if (this.unjudgedNotes.length === 0) {
            const lastNote = this.level.notes[this.level.notes.length - 1];
            if (this.currentBeat > lastNote.beat + this.windows.bad) {
                return { result: 'ENDED' };
            }
        }
        
        return null;
    }

    public judgeHit(): { result: HitResult, note?: NoteData } {
        if (!this.isPlaying) return { result: 'EMPTY' };

        // 如果没有音符了，直接算空挥
        if (this.unjudgedNotes.length === 0) return { result: 'EMPTY' };

        const nextNote = this.unjudgedNotes[0];
        const diff = this.currentBeat - nextNote.beat; // 正数=late，负数=fast
        const absDiff = Math.abs(diff);

        // 判定逻辑
        if (absDiff <= this.windows.perfect) {
            this.unjudgedNotes.shift();
            return { result: 'PERFECT', note: nextNote };
        } else if (absDiff <= this.windows.bad) {
            this.unjudgedNotes.shift();
            // 根据 diff 判断是 fast 还是 late
            const badResult = diff < 0 ? 'BAD_FAST' : 'BAD_LATE';
            return { result: badResult, note: nextNote };
        }

        return { result: 'EMPTY' };
    }
}