import { describeRobotPlay, isDamageCard } from '../../features/game/data/cardLabels';

describe('isDamageCard', () => {
  it('is true for SPAM, Worm and Trojan Horse only', () => {
    expect(isDamageCard('SPAM')).toBe(true);
    expect(isDamageCard('WORM')).toBe(true);
    expect(isDamageCard('TROJAN_HORSE')).toBe(true);
    expect(isDamageCard('MOVE_1')).toBe(false);
    expect(isDamageCard('AGAIN')).toBe(false);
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

  it('shows a Worm as a reboot, not as a card that was replaced by nothing', () => {
    expect(describeRobotPlay({ playedCard: 'WORM', replacementCard: null, rebooted: true, damageTaken: 2 })).toEqual({
      text: 'Worm · Rebooted · +2 SPAM',
      label: 'Played Worm, Rebooted, Took 2 SPAM cards',
    });
  });

  it('shows the card played in place of a Trojan Horse, and the SPAM it gave', () => {
    expect(describeRobotPlay({ playedCard: 'TROJAN_HORSE', replacementCard: 'MOVE_2', damageTaken: 2 })).toEqual({
      text: 'Trojan Horse → Move 2 · +2 SPAM',
      label: 'Played Trojan Horse, replaced by Move 2, Took 2 SPAM cards',
    });
  });

  it('shows a Worm drawn in place of a damage card as a reboot', () => {
    expect(describeRobotPlay({ playedCard: 'SPAM', replacementCard: 'WORM', rebooted: true, damageTaken: 2 })?.text).toBe(
      'SPAM → Worm · Rebooted · +2 SPAM',
    );
  });

  it('shows the card an Again played instead of repeating a Trojan Horse', () => {
    expect(describeRobotPlay({ playedCard: 'AGAIN', replacementCard: 'TURN_LEFT' })).toEqual({
      text: 'Again → Turn Left',
      label: 'Played Again, replaced by Turn Left',
    });
    expect(describeRobotPlay({ playedCard: 'AGAIN', replacementCard: null })).toEqual({ text: 'Again', label: 'Played Again' });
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
