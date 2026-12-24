/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import { createComponent } from '@lit/react';
import React from 'react';
import {
  CDSCard,
  CDSCardBody,
  CDSCardFooter,
  CDSCardHeader,
  CDSCardMedia,
  CDSCardTitle,
} from '@carbon/web-components/es/components/card/index.js';

const Card = createComponent({
  tagName: CDSCard.is,
  elementClass: CDSCard,
  react: React,
});

const CardHeader = createComponent({
  tagName: CDSCardHeader.is,
  elementClass: CDSCardHeader,
  react: React,
});

const CardTitle = createComponent({
  tagName: CDSCardTitle.is,
  elementClass: CDSCardTitle,
  react: React,
});

const CardBody = createComponent({
  tagName: CDSCardBody.is,
  elementClass: CDSCardBody,
  react: React,
});

const CardMedia = createComponent({
  tagName: CDSCardMedia.is,
  elementClass: CDSCardMedia,
  react: React,
});

const CardFooter = createComponent({
  tagName: CDSCardFooter.is,
  elementClass: CDSCardFooter,
  react: React,
});

export { Card, CardBody, CardFooter, CardHeader, CardMedia, CardTitle };
