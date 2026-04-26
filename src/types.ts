export interface NoteData {
    id: number;
    beat: number;
    type: 'normal' | 'ghost';
    midi: number; // ✨ 新增：决定这个音符在判定时的音高
}

export interface LevelData {
    bpm: number;
    offset: number;    // 音乐开头的空白时间(秒)
    notes: NoteData[];
}

export type HitResult = 'PERFECT' | 'BAD_FAST' | 'BAD_LATE' | 'MISS' | 'EMPTY' | 'ENDED';
