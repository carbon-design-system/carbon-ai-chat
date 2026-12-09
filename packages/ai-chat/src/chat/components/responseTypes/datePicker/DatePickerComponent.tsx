/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Checkmark32 from '@carbon/icons/es/checkmark/32.js';
import { carbonIconToReact } from '../../../utils/carbonIcon.js';
import Button from '../../../components/carbon/Button.js';
import {
  DatePickerInput,
  DatePicker,
} from '../../../components/carbon/DatePicker.js';
import { DATE_PICKER_INPUT_KIND } from '@carbon/web-components/es/components/date-picker/defs.js';
import dayjs from 'dayjs';
import { BaseOptions } from 'flatpickr/dist/types/options';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useIntl } from '../../../hooks/useIntl.js';
import { useSelector } from '../../../hooks/useSelector.js';
import {
  applyDynamicStyles,
  clearDynamicStyles,
} from '../../../utils/cspStyleUtils.js';

import { ScrollElementIntoViewFunction } from '../../../components-legacy/MessagesComponent.js';
import { useOnMount } from '../../../hooks/useOnMount.js';
import { useServiceManager } from '../../../hooks/useServiceManager.js';
import { useMessageItem } from '../../../hooks/useDrawnMessageItems.js';
import { AppState } from '../../../../types/state/AppState.js';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem.js';

import { ENGLISH_US_DATE_FORMAT } from '../../../../sdk/utils/constants.js';
import {
  sanitizeDateFormat,
  toAssistantDateFormat,
  toUserDateFormat,
} from '../../../utils/dateUtils.js';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import { loadDayjsLocale } from '../../../../sdk/utils/languageUtils.js';
import { createMessageRequestForDate } from '../../../../sdk/utils/messageUtils.js';
import { consoleError } from '../../../../sdk/utils/miscUtils.js';
import { DateItem } from '../../../../types/messaging/Messages.js';
import { MessageSendSource } from '../../../../types/events/eventBusTypes.js';

const Checkmark = carbonIconToReact(Checkmark32);

interface DatePickerComponentProps {
  /**
   * The message to display.
   */
  localMessage: LocalMessageItem<DateItem>;

  /**
   * Indicates if the input should be disabled.
   */
  disabled: boolean;

  /**
   * This is used to scroll the date picker into view.
   */
  scrollElementIntoView: ScrollElementIntoViewFunction;
}

/**
 * This component handles rendering a carbon date picker for the date response type. It handles sending the selected
 * date value as the standard ISO date format and ensuring the message request displays the user's input selection.
 */
function DatePickerComponent(props: DatePickerComponentProps) {
  const { localMessage, disabled, scrollElementIntoView } = props;
  const serviceManager = useServiceManager();
  const { formatMessage } = useIntl();
  const webChatLocale = useSelector(
    (state: AppState) => state.config.public.locale || 'en'
  );
  const messageItem = useMessageItem(localMessage.ui_state.id);
  const uuidRef = useRef(uuid());
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [userDisplayValue, setUserDisplayValue] = useState<string>();
  const [flatpickrFormat, setFlatpickrFormat] = useState<string>();
  const [userDisplayFormat, setUserDisplayFormat] = useState<string>();
  const [flatpickrLocale, setFlatpickrLocale] =
    useState<BaseOptions['locale']>();
  const [dayjsLocale, setDayjsLocale] = useState<string>();
  const datePickerRef = useRef<any>(null);
  const valueForAssistantRef = useRef<string>(undefined);
  // Track elements styled via the dynamic stylesheet so we can drop the
  // rules on unmount and avoid leaking dead selectors.
  const styledElementsRef = useRef<{
    calendar: HTMLElement | null;
    container: HTMLElement | null;
    datePicker: HTMLElement | null;
  }>({ calendar: null, container: null, datePicker: null });
  const inputLabel = formatMessage(
    { id: 'datePicker_chooseDate' },
    {
      format: userDisplayFormat,
    }
  );
  const confirmButtonLabel = formatMessage({ id: 'datePicker_confirmDate' });
  const isDateInfoReady = Boolean(
    flatpickrFormat && userDisplayFormat && flatpickrLocale && dayjsLocale
  );

  /**
   * Handles setting the necessary date info that will handle formatting the user's selected date value using the
   * provided locale.
   */
  function setDateInfoForLocale(locale: string) {
    // Get the date format for the given locale from dayjs, or default to the mm/dd/yyyy.
    const format =
      dayjs.Ls[locale]?.formats?.L?.toLocaleLowerCase() ||
      ENGLISH_US_DATE_FORMAT;
    const dateFormat = sanitizeDateFormat(format);

    setDayjsLocale(locale);
    setFlatpickrLocale(calcFlatpickrLocale(locale));
    setUserDisplayFormat(dateFormat);
    setFlatpickrFormat(getFlatpickrDateFormat(dateFormat));
  }

  /**
   * When the user confirms their date selection we should send that date info to the assistant.
   */
  const handlerSendDate = useCallback(() => {
    const { ui_state, fullMessageID: responseID } = localMessage;
    const localMessageID = ui_state.id;
    const request = createMessageRequestForDate(
      valueForAssistantRef.current,
      userDisplayValue,
      responseID
    );

    serviceManager.actions.sendWithCatch(
      request,
      MessageSendSource.DATE_PICKER,
      {
        setValueSelectedForMessageID: localMessageID,
      }
    );
  }, [localMessage, serviceManager, userDisplayValue]);

  const handleOpen = useCallback(() => {
    setIsCalendarOpen(true);

    const datePicker = datePickerRef.current;
    const root = datePicker?.renderRoot;
    if (!datePicker || !root) {
      return;
    }

    const container = root.querySelector(
      '#floating-menu-container'
    ) as HTMLElement | null;
    const calendar = container?.querySelector(
      '.cds--date-picker__calendar'
    ) as HTMLElement | null;

    if (calendar) {
      applyDynamicStyles(calendar, 'date-picker-calendar', {
        position: 'unset',
      });
      styledElementsRef.current.calendar = calendar;
    }
    if (container) {
      applyDynamicStyles(container, 'date-picker-container', {
        position: 'unset',
      });
      styledElementsRef.current.container = container;
    }

    if (calendar) {
      const onAnimationEnd = () => {
        scrollElementIntoView(calendar, 0, 24);
        calendar.removeEventListener('animationend', onAnimationEnd);
      };
      calendar.addEventListener('animationend', onAnimationEnd);
    }

    applyDynamicStyles(datePicker, 'date-picker-host', {
      display: 'flex',
      'flex-direction': 'column',
    });
    styledElementsRef.current.datePicker = datePicker;
  }, [scrollElementIntoView]);

  useEffect(() => {
    // styledElementsRef is a manual container populated by handleOpen, not
    // a JSX-attached ref — React doesn't reset it on unmount, so reading
    // .current in cleanup is intentional. The exhaustive-deps lint can't
    // distinguish the two cases.
    const styled = styledElementsRef;
    return () => {
      const { calendar, container, datePicker } = styled.current;
      clearDynamicStyles(calendar, 'date-picker-calendar');
      clearDynamicStyles(container, 'date-picker-container');
      clearDynamicStyles(datePicker, 'date-picker-host');
    };
  }, []);

  useOnMount(() => {
    const localeFromMessage = webChatLocale;
    const { originalUserText } = localMessage.ui_state;
    const fromHistory = messageItem?.origin === 'history';

    // If this message is from history and a user has made a previous selection, set the value in the input.
    if (fromHistory && originalUserText) {
      setUserDisplayValue(originalUserText);
    }

    try {
      // Load the date formats for the given locale if it was previously loaded.
      if (dayjs.Ls[localeFromMessage]) {
        setDateInfoForLocale(localeFromMessage);
      } else {
        loadDayjsLocale(localeFromMessage).then((locale: string) => {
          setDateInfoForLocale(locale);
        });
      }
    } catch {
      consoleError(
        `Locale ${dayjsLocale} is not recognized by Carbon AI Chat. Defaulting to English(US).`
      );
      setDateInfoForLocale('en');
    }
  });

  return (
    <div className="cds-aichat--date-picker">
      {isDateInfoReady && (
        <DatePicker
          ref={datePickerRef}
          allow-input="true"
          close-on-select="true"
          date-format={flatpickrFormat}
          onFocus={handleOpen}
          onClick={handleOpen}
          onChange={(e: CustomEvent) => {
            const dates = e.detail.selectedDates;
            if (dates.length) {
              const date = dates[0];
              // The assistant should receive the date value in ISO format.
              valueForAssistantRef.current = toAssistantDateFormat(date);
              // Use the date object to get a date string in the expected format.
              setUserDisplayValue(toUserDateFormat(date, userDisplayFormat));
              setIsCalendarOpen(false);
            }
          }}>
          <DatePickerInput
            id={uuidRef.current}
            disabled={disabled}
            kind={DATE_PICKER_INPUT_KIND.SINGLE}
            label-text={inputLabel}
            placeholder={userDisplayFormat}
            warn-text=""></DatePickerInput>
        </DatePicker>
      )}
      {!disabled && !isCalendarOpen && userDisplayValue && (
        <Button
          className="cds-aichat--date-picker__confirm-button"
          onClick={handlerSendDate}>
          <Checkmark slot="icon" />
          {confirmButtonLabel}
        </Button>
      )}
    </div>
  );
}

/**
 * Returns an object of locales that are accepted as locale values for flatpickr library used in the carbon date picker
 * component and dayjs library.
 */
function calcFlatpickrLocale(localeValue: string) {
  // flatpickr does support the locale zh-tw, but it won't recognize it unless it has an underscore instead of a dash.
  if (localeValue === 'zh-tw') {
    return 'zh_tw';
  }

  // For the flatpickr library, if the value provided contains a region in the locale, only the language will be
  // returned since the library seems to mostly support locales without the region.
  //
  // flatpickr - https://github.com/flatpickr/flatpickr/tree/master/src/l10n
  return (
    localeValue.includes('-') ? localeValue.split('-')[0] : localeValue
  ) as BaseOptions['locale'];
}

/**
 * Returns a date format that would be valid for the flatpickr library used in the carbon date picker component.
 */
function getFlatpickrDateFormat(format: string) {
  const dash = format.includes('-') ? '-' : '/';
  const firstChar = format.toLocaleLowerCase().trim()[0];

  if (firstChar === 'm') {
    return `m${dash}d${dash}Y`;
  }

  if (firstChar === 'd') {
    return `d${dash}m${dash}Y`;
  }

  if (firstChar === 'y') {
    return `Y${dash}m${dash}d`;
  }

  throw Error(`The provided format ${format} is invalid.`);
}

const DatePickerComponentExport = React.memo(DatePickerComponent);

export { DatePickerComponentExport as DatePickerComponent };
