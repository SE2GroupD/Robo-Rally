import { render, screen } from '@testing-library/react';
import { PhaseTrack } from '../../features/game/components/gameplay/PhaseTrack';

it.each([
  ['program', 'Program'],
  ['activate', 'Activate'],
] as const)('marks the %s phase as the current step', (phase, label) => {
  render(<PhaseTrack phase={phase} />);
  const steps = screen.getAllByRole('listitem');
  expect(steps).toHaveLength(2);
  expect(steps.find((step) => step.getAttribute('aria-current') === 'step')).toHaveTextContent(label);
});
