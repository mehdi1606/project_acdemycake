/**
 * The help assistant (its button, panel and all help articles) is downloaded after the
 * page itself, so it never delays the first screen on a slow connection.
 */
import React, { Suspense, lazy } from 'react';

const HelpAssistant = lazy(() => import(/* webpackChunkName: "help" */ './HelpAssistant'));

type Props = React.ComponentProps<typeof HelpAssistant>;

const LazyHelpAssistant: React.FC<Props> = (props) => (
  <Suspense fallback={null}>
    <HelpAssistant {...props} />
  </Suspense>
);

export default LazyHelpAssistant;
