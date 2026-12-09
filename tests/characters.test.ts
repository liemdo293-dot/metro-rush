import { describe, expect, it } from 'vitest';
import { CHARACTERS } from '../src/config/content';
import { GlbCharacterModel } from '../src/engine/render/GlbCharacterModel';
import { createDefaultSave, sanitize } from '../src/services/storage';

describe('traveler GLB skin', () => {
  const traveler = CHARACTERS.find((c) => c.id === 'traveler_glb');

  it('exists, is free and points to the GLB', () => {
    expect(traveler).toBeDefined();
    expect(traveler!.price).toBe(0);
    expect(traveler!.glb).toBe('models/player_web.json');
  });

  it('has unique character ids', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('is unlocked in new and old saves', () => {
    expect(createDefaultSave().unlockedCharacters).toContain('traveler_glb');
    expect(sanitize({ unlockedCharacters: ['kai'], selectedCharacter: 'traveler_glb' }).selectedCharacter).toBe('traveler_glb');
  });

  it('maps poses to clips', () => {
    expect(GlbCharacterModel.clipForPose('run')).toBe('run');
    expect(GlbCharacterModel.clipForPose('jump')).toBe('jump');
    expect(GlbCharacterModel.clipForPose('roll')).toBe('roll');
    expect(GlbCharacterModel.clipForPose('idle')).toBe('idle');
    expect(GlbCharacterModel.clipForPose('crash')).toBe('idle');
  });
});
