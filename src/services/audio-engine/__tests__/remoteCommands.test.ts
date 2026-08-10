import { runRemoteCommand, type RemoteCommandTarget } from '../remoteCommands';

function makeTarget(): RemoteCommandTarget & {
  calls: string[];
} {
  const calls: string[] = [];
  return {
    calls,
    next: async () => {
      calls.push('next');
    },
    previous: async () => {
      calls.push('previous');
    },
  };
}

describe('runRemoteCommand', () => {
  it('routes next to the queue', async () => {
    const target = makeTarget();
    await runRemoteCommand('next', target);
    expect(target.calls).toEqual(['next']);
  });

  it('routes previous to the queue', async () => {
    const target = makeTarget();
    await runRemoteCommand('previous', target);
    expect(target.calls).toEqual(['previous']);
  });

  // The native side sends a string. A build where the module and the expo-audio
  // patch disagree must do nothing rather than reach for a missing method.
  it.each(['', 'NEXT', 'skip', 'play', 'nextTrack'])(
    'ignores the unknown command %p',
    async (command) => {
      const target = makeTarget();
      await runRemoteCommand(command, target);
      expect(target.calls).toEqual([]);
    },
  );

  it('does not serialise, so a fast double press moves two tracks', async () => {
    const target = makeTarget();

    // Both issued before either settles, the way a headset double-tap arrives.
    await Promise.all([
      runRemoteCommand('next', target),
      runRemoteCommand('next', target),
    ]);

    expect(target.calls).toEqual(['next', 'next']);
  });

  it('swallows a failure rather than taking an unhandled rejection', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const target: RemoteCommandTarget = {
      next: async () => {
        throw new Error('track file is gone');
      },
      previous: async () => undefined,
    };

    await expect(runRemoteCommand('next', target)).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(
      '[loopwave] remote next failed',
      expect.any(Error),
    );

    warn.mockRestore();
  });

  it('reports the failing command by name', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const target: RemoteCommandTarget = {
      next: async () => undefined,
      previous: async () => {
        throw new Error('nope');
      },
    };

    await runRemoteCommand('previous', target);
    expect(warn).toHaveBeenCalledWith(
      '[loopwave] remote previous failed',
      expect.any(Error),
    );

    warn.mockRestore();
  });
});
