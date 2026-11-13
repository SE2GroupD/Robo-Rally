import { describeRobotPlay, isDamageCard } from '../../features/game/data/cardLabels';

describe('isDamageCard', () => {
  it('is true for SPAM only', () => {
    expect(isDamageCard('SPAM')).toBe(true);
    expect(isDamageCard('MOVE_1')).toBe(false);
    expect(isDamageCard('WEASEL_ROUTINE')).toBe(false);
  });
});

describe('describeRobotPlay', () => {
  it('names a played programming card', () => {
    expect(describeRobotPlay({ playedCard: 'MOVE_1' })).toEqual({ text: 'Move 1', label: 'Played Move 1' });
  });

  it('shows which card was played in place of a SPAM', () => {
    expect(describeRobotPlay({ playedCard: 'SPAM', replacementCard: 'MOVE_2' })).toEqual({
      text: 'SPAM → Move 2',
      label: 'Played SPAM, replaced by Move 2',
    });
  });

  it('says so when the deck had no card to play instead of a SPAM', () => {
    expect(describeRobotPlay({ playedCard: 'SPAM', replacementCard: null })).toEqual({
      text: 'SPAM → nothing',
      label: 'Played SPAM, replaced by no card',
    });
  });

  it('reports a reboot and the damage taken, with or without a card', () => {
    expect(describeRobotPlay({ rebooted: true, damageTaken: 2 })).toEqual({
      text: 'Rebooted · +2 SPAM',
      label: 'Rebooted, Took 2 SPAM cards',
    });
    expect(describeRobotPlay({ playedCard: 'MOVE_3', rebooted: true })?.text).toBe('Move 3 · Rebooted');
    expect(describeRobotPlay({ damageTaken: 1 })).toEqual({ text: '+1 SPAM', label: 'Took 1 SPAM card' });
  });

  it('says nothing when nothing happened', () => {
    expect(describeRobotPlay({})).toBeNull();
    expect(describeRobotPlay({ damageTaken: 0, rebooted: false })).toBeNull();
  });
});
