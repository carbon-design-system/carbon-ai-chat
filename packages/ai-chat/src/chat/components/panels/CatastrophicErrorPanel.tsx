/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createComponent } from '@lit/react';
import { MarkdownWithDefaults } from '../helpers/MarkdownWithDefaults/MarkdownWithDefaults';
import { PanelBodyContentAdapter } from './PanelBodyContentAdapter';
import {
  ErrorBody,
  type CatastrophicErrorPanelProps,
} from './native/ErrorBody';
import type {
  PanelBodyContentDetail,
  PanelBodyContentReadyEvent,
} from './native/panelBodyContent';
import { useChatMountStateInstance } from '../../hooks/useChatMountState';

const nativeErrorBodyEvents = { onPanelContentReady: 'panel-content-ready' };

const NativeErrorBody = createComponent({
  tagName: ErrorBody.is,
  elementClass: ErrorBody,
  react: React,
  events: nativeErrorBodyEvents,
});

function CatastrophicErrorPanel({
  title,
  ...props
}: CatastrophicErrorPanelProps) {
  const viewState = useChatMountStateInstance();
  const releaseInitialCommit = useRef<() => void>(undefined);
  const [content, setContent] = useState<PanelBodyContentDetail | null>();
  const bodyRef = useRef<ErrorBody>(null);
  useLayoutEffect(() => {
    const release = viewState.holdInitialReactCommit();
    releaseInitialCommit.current = release;
    return release;
  }, [viewState]);
  useEffect(() => {
    if (content !== undefined) {
      releaseInitialCommit.current?.();
    }
  }, [content, viewState]);
  useEffect(() => {
    if (content) {
      void bodyRef.current?.refreshDescription();
    }
  }, [content]);
  const onPanelContentReady = useCallback(
    (event: PanelBodyContentReadyEvent) => {
      const next = event.detail;
      setContent((current) =>
        current !== undefined &&
        current?.target === next?.target &&
        current?.text === next?.text
          ? current
          : next
      );
    },
    []
  );

  return (
    <>
      <NativeErrorBody
        {...props}
        ref={bodyRef}
        panelTitle={title}
        onPanelContentReady={onPanelContentReady}
      />
      {content && (
        <PanelBodyContentAdapter target={content.target}>
          <MarkdownWithDefaults text={content.text} highlight />
        </PanelBodyContentAdapter>
      )}
    </>
  );
}

export default CatastrophicErrorPanel;
