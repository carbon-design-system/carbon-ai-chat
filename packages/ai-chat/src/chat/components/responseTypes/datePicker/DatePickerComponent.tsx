/*
 *  Copyright IBM Corp. 2025, 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

import Checkmark32 from '@carbon/icons/es/checkmark/32.js';
import { carbonIconToReact } from '../../../utils/carbonIcon';
import Button from '../../../components/carbon/Button';
import {
  DatePickerInput,
  DatePicker,
} from '../../../components/carbon/DatePicker';
import { DATE_PICKER_INPUT_KIND } from '@carbon/web-components/es/components/date-picker/defs.js';
import { prefix as carbonPrefix } from '@carbon/web-components/es/globals/settings.js';
import dayjs from 'dayjs';
import { BaseOptions } from 'flatpickr/dist/types/options';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAriaAnnouncer } from '../../../hooks/useAriaAnnouncer';
import { useIntl } from '../../../hooks/useIntl';
import { useSelector } from '../../../hooks/useSelector';
import {
  applyDynamicStyles,
  clearDynamicStyles,
} from '../../../utils/cspStyleUtils';

import { ScrollElementIntoViewFunction } from '../../../components-legacy/MessagesComponent';
import { useOnMount } from '../../../hooks/useOnMount';
import { useServiceManager } from '../../../hooks/useServiceManager';
import { useMessageItem } from '../../../hooks/useDrawnMessageItems';
import { AppState } from '../../../../types/state/AppState';
import { LocalMessageItem } from '../../../../types/messaging/LocalMessageItem';

import { ENGLISH_US_DATE_FORMAT } from '../../../../sdk/utils/constants';
import {
  getFlatpickrDateFormat,
  isValidTypedDate,
  sanitizeDateFormat,
  toAssistantDateFormat,
  toUserDateFormat,
} from '../../../utils/dateUtils';
import { uuid } from '@carbon/ai-chat-components/es/globals/utils/uuid.js';
import { loadDayjsLocale } from '../../../../sdk/utils/languageUtils';
import { createMessageRequestForDate } from '../../../../sdk/utils/messageUtils';
import { consoleError } from '../../../../sdk/utils/miscUtils';
import { DateItem } from '../../../../types/messaging/Messages';
import { MessageSendSource } from '../../../../types/events/eventBusTypes';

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
  const ariaAnnouncer = useAriaAnnouncer();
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
  const [isInvalid, setIsInvalid] = useState(false);
  // Set while a rejected entry is being handled, so the change event flatpickr fires for the date it rolled the
  // text into is ignored.
  const rejectedRef = useRef(false);
  const lastRejectedTextRef = useRef<string>(undefined);
  const isSelectingDayRef = useRef(false);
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
  const invalidLabel = formatMessage(
    { id: 'datePicker_invalidDate' },
    { format: userDisplayFormat }
  );
  const invalidTextID = `${uuidRef.current}-invalid-text`;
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

  /**
   * Flatpickr rolls typed overflow such as 14/40/2025 into another real date, so the typed text has to be read
   * before flatpickr parses it. Runs in the capture phase on Enter and on blur.
   */
  const checkTypedText = useCallback(
    (event: Event) => {
      if (isSelectingDayRef.current) {
        return;
      }
      const input = datePickerRef.current?.querySelector(
        'cds-date-picker-input'
      )?.input as HTMLInputElement | undefined;
      if (!input || event.composedPath()[0] !== input) {
        return;
      }

      const text = input.value;
      if (!text.trim() || isValidTypedDate(text, flatpickrFormat)) {
        lastRejectedTextRef.current = undefined;
        setIsInvalid(false);
        return;
      }

      rejectedRef.current = true;
      valueForAssistantRef.current = undefined;
      setUserDisplayValue(undefined);
      setIsInvalid(true);
      if (lastRejectedTextRef.current !== text) {
        lastRejectedTextRef.current = text;
        ariaAnnouncer({
          messageID: 'datePicker_invalidDate',
          messageValues: { format: userDisplayFormat },
          assertive: true,
        });
      }
      // Once flatpickr finishes, put back what the user typed so the field matches the error.
      setTimeout(() => {
        rejectedRef.current = false;
        input.value = text;
      }, 0);
    },
    [ariaAnnouncer, flatpickrFormat, userDisplayFormat]
  );

  const handleOpen = useCallback(
    (event?: React.SyntheticEvent) => {
      if (event) {
        const path = (event.nativeEvent as Event)?.composedPath?.() || [];
        const isCalendarClick = path.some(
          (node) =>
            node instanceof Element &&
            (node.classList.contains('flatpickr-day') ||
              node.classList.contains(
                `${carbonPrefix}--date-picker__calendar`
              ) ||
              node.classList.contains('flatpickr-calendar') ||
              node.id === 'floating-menu-container')
        );
        if (isCalendarClick) {
          return;
        }
      }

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
        `.${carbonPrefix}--date-picker__calendar`
      ) as HTMLElement | null;

      if (calendar) {
        applyDynamicStyles(calendar, 'date-picker-calendar', {
          position: 'unset',
        });
        styledElementsRef.current.calendar = calendar;
      }
      if (container) {
        // Carbon sets `position: fixed` through an ID selector, which outranks the attribute selector this rule
        // gets. Without `!important` the container stays fixed and the calendar opens far below the input.
        applyDynamicStyles(container, 'date-picker-container', {
          position: 'unset !important',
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
    },
    [scrollElementIntoView]
  );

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

  useEffect(() => {
    const picker = datePickerRef.current as HTMLElement | null;
    if (!picker) {
      return undefined;
    }
    const onKeydown = (event: Event) => {
      if ((event as KeyboardEvent).key === 'Enter') {
        checkTypedText(event);
      }
    };
    const onStartSelectDay = (event: Event) => {
      const isDay = event
        .composedPath()
        .some(
          (node) =>
            node instanceof Element && node.classList.contains('flatpickr-day')
        );
      if (isDay) {
        isSelectingDayRef.current = true;
        if (event.type === 'mousedown') {
          // Keep focus in the field. If it blurred here, flatpickr would parse the typed text again, roll it to
          // another date, and redraw the days before the click lands.
          event.preventDefault();
        }
      }
    };
    const onEndSelectDay = () => {
      if (isSelectingDayRef.current) {
        setTimeout(() => {
          isSelectingDayRef.current = false;
        }, 0);
      }
    };
    picker.addEventListener('keydown', onKeydown, true);
    picker.addEventListener('blur', checkTypedText, true);
    picker.addEventListener('pointerdown', onStartSelectDay, true);
    picker.addEventListener('mousedown', onStartSelectDay, true);
    window.addEventListener('pointerup', onEndSelectDay);
    window.addEventListener('pointercancel', onEndSelectDay);
    window.addEventListener('mouseup', onEndSelectDay);
    return () => {
      picker.removeEventListener('keydown', onKeydown, true);
      picker.removeEventListener('blur', checkTypedText, true);
      picker.removeEventListener('pointerdown', onStartSelectDay, true);
      picker.removeEventListener('mousedown', onStartSelectDay, true);
      window.removeEventListener('pointerup', onEndSelectDay);
      window.removeEventListener('pointercancel', onEndSelectDay);
      window.removeEventListener('mouseup', onEndSelectDay);
    };
  }, [isDateInfoReady, checkTypedText]);

  // Carbon renders the error text without tying it to the input, so do that here.
  // Note: Tested against @carbon/web-components v2.x (which renders the requirement element
  // inside cds-date-picker-input's shadow DOM).
  useEffect(() => {
    const pickerInput = datePickerRef.current?.querySelector(
      'cds-date-picker-input'
    );
    if (!pickerInput) {
      return undefined;
    }
    let cancelled = false;
    pickerInput.updateComplete.then(() => {
      const input = pickerInput.input as HTMLInputElement | undefined;
      const requirement = pickerInput.shadowRoot?.querySelector(
        `.${carbonPrefix}--form-requirement`
      );
      if (cancelled || !input) {
        return;
      }
      if (isInvalid && requirement) {
        requirement.id = invalidTextID;
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', invalidTextID);
      } else {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isInvalid, isDateInfoReady, invalidTextID]);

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
            isSelectingDayRef.current = false;
            if (rejectedRef.current) {
              return;
            }
            const dates = e.detail.selectedDates;
            if (dates.length) {
              const date = dates[0];
              // The assistant should receive the date value in ISO format.
              valueForAssistantRef.current = toAssistantDateFormat(date);
              // Use the date object to get a date string in the expected format.
              setUserDisplayValue(toUserDateFormat(date, userDisplayFormat));
              setIsCalendarOpen(false);
              lastRejectedTextRef.current = undefined;
              setIsInvalid(false);
            } else {
              // The field was cleared, so there is no date to confirm.
              valueForAssistantRef.current = undefined;
              setUserDisplayValue(undefined);
              lastRejectedTextRef.current = undefined;
              setIsInvalid(false);
            }
          }}>
          <DatePickerInput
            id={uuidRef.current}
            disabled={disabled}
            invalid={isInvalid}
            invalidText={invalidLabel}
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

const DatePickerComponentExport = React.memo(DatePickerComponent);

export { DatePickerComponentExport as DatePickerComponent };
