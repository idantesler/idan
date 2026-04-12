import React from 'react';
import { Composition } from 'remotion';
import { ARRChart } from './ARRChart';

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="ARRComposition"
      component={ARRChart}
      durationInFrames={180}
      fps={30}
      width={1920}
      height={1080}
    />
  );
};
