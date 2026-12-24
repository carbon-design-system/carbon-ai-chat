/*
 *  Copyright IBM Corp. 2026
 *
 *  This source code is licensed under the Apache-2.0 license found in the
 *  LICENSE file in the root directory of this source tree.
 *
 *  @license
 */

/**
 * Every type the package entries export follows the naming rule in
 * `src/types/references/naming.md`, or is listed in {@link EXCEPTIONS} with a reason. ESLint bans
 * words in the folders that declare public types; this file reads the entries, so it also covers
 * types declared elsewhere (`react/`, `web-components/`) and the checks that need a type's
 * heritage.
 */

import path from 'node:path';
import ts from 'typescript';
import { ENTRIES, entryProgram, exportsOf } from './helpers/sdkSurface';

/** Prefixes whose members follow their family's pattern instead of ending in a role. */
const FAMILY =
  /^(BusEvent|Render|WC|Markdown|ChatInstance|ChatUIInstance)(?=[A-Z]|$)/;

/** The closed role list. */
const ROLE =
  /(Config|State|Options|Props|Attributes|Data|Info|Args|Result|Detail|Item|Chunk|Type|Kind|Status|Reason|Source)$/;

/** The bans, as in the `naming-convention` block of `eslint.config.mjs`. */
const BANNED =
  /Public(?![a-z])|^I(?!Frame)[A-Z]|Ids?(?=[A-Z]|$)|^Base(?=[A-Z])|Base$|Impl(?![a-z])/;

const THE_THING = 'is the thing, so takes no role';
const WIRE = 'wire format the backend sends; is the thing';
const COMPONENTS =
  're-declared from @carbon/ai-chat-components, which names its own types';
const HELPER = 'generic type helper, not a domain type';
const FUNCTION = 'a function type, named for what it does';
const KEPT = '1.x name kept in 2.0.0';
const REMOVED = 'removed in 2.0.0 by #3145; listed until that lands here';

/** Exports that neither end in a role nor belong to a family, each with its reason. */
const EXCEPTIONS: Record<string, string> = {
  AdditionalDataToAgent: THE_THING,
  AgentAvailability: THE_THING,
  BaseGenericItem: KEPT,
  BaseMessageInput: KEPT,
  BaseSuggestionConfig: KEPT,
  CHAT_BUTTON_KIND: COMPONENTS,
  CHAT_BUTTON_SIZE: COMPONENTS,
  CarbonTheme: REMOVED,
  ChainOfThoughtStep: WIRE,
  ChangeFunction: FUNCTION,
  ChatStateAccess: THE_THING,
  ConversationalSearchItemCitation: WIRE,
  CustomMarkdownRenderers: THE_THING,
  CustomMenuOption: THE_THING,
  CustomPanelInstance: THE_THING,
  DeepPartial: HELPER,
  EventBus: THE_THING,
  EventBusHandler: FUNCTION,
  EventBusSubscription: THE_THING,
  EventBusSubscriptions: THE_THING,
  EventInput: WIRE,
  ExcludedTrigger: COMPONENTS,
  ExternalFileReference: WIRE,
  FileFieldValue: WIRE,
  FileStatusValue: KEPT,
  FileUpload: COMPONENTS,
  FileUploadCapabilities: THE_THING,
  GenericItemMessageFeedbackCategories: WIRE,
  HomeScreenStarterButton: THE_THING,
  HorizontalCellAlignment: WIRE,
  IFrameItemDisplayOption: WIRE,
  IncreaseOrDecrease: KEPT,
  InlineFile: WIRE,
  ItemStreamingMetadata: WIRE,
  KeyboardShortcuts: KEPT,
  LanguagePack: THE_THING,
  LayoutCustomProperties: REMOVED,
  MediaFileAccessibility: WIRE,
  MediaItemDimensions: WIRE,
  MediaSubtitleTrack: WIRE,
  MediaTranscript: WIRE,
  Message: WIRE,
  MessageHistoryFeedback: WIRE,
  MessageInput: WIRE,
  MessageOutput: WIRE,
  MessageRequest: WIRE,
  MessageRequestHistory: WIRE,
  MessageResponse: WIRE,
  MessageResponseHistory: WIRE,
  MessageResponseTypes: KEPT,
  ObjectMap: HELPER,
  OptionItemPreference: WIRE,
  PageObjectID: THE_THING,
  PartialItemChunkWithID: WIRE,
  PartialResponse: WIRE,
  PendingUpload: THE_THING,
  ReasoningStep: WIRE,
  ReasoningSteps: WIRE,
  RequestUserProfile: WIRE,
  ResponseUserProfile: WIRE,
  SelectionDisplay: WIRE,
  ServiceDesk: THE_THING,
  ServiceDeskCallback: THE_THING,
  ServiceDeskCapabilities: THE_THING,
  SingleOption: WIRE,
  StructuredField: WIRE,
  SystemMessageVariant: WIRE,
  TestID: THE_THING,
  TokenChipAttrs: COMPONENTS,
  TokenTree: COMPONENTS,
  ToolbarAction: COMPONENTS,
  UpsertMessageUpdater: FUNCTION,
  VerticalCellAlignment: WIRE,
  WithBodyAndFooter: WIRE,
  WriteableElementName: KEPT,
  WriteableElements: THE_THING,
};

/** Names a ban would reject, kept from 1.x. Each is also on {@link EXCEPTIONS}. */
const KEPT_BANNED = [
  'BaseGenericItem',
  'BaseMessageInput',
  'BaseSuggestionConfig',
];

const OMIT_FIXTURE = path.resolve(
  import.meta.dirname,
  'fixtures/omitHeritage.fixture.ts'
);

const program = entryProgram([
  ENTRIES.client,
  ENTRIES.server,
  ENTRIES.sdk,
  OMIT_FIXTURE,
]);
const checker = program.getTypeChecker();
const TYPE =
  ts.SymbolFlags.Interface |
  ts.SymbolFlags.TypeAlias |
  ts.SymbolFlags.Enum |
  ts.SymbolFlags.Class;

function typesOf(file: string) {
  return new Map(
    [...exportsOf(program, file)].filter(([, symbol]) => symbol.flags & TYPE)
  );
}

const client = typesOf(ENTRIES.client);
const server = typesOf(ENTRIES.server);
const sdk = typesOf(ENTRIES.sdk);
const entryTypes = new Map([...client, ...server]);
const allTypes = new Map([...entryTypes, ...sdk]);

function followsRule(name: string) {
  return FAMILY.test(name) || ROLE.test(name);
}

it('reads the exported types of both entries', () => {
  expect(client.size).toBeGreaterThan(200);
  expect(server.size).toBeGreaterThan(200);
});

it('names every exported type for its family or role, or lists it as an exception', () => {
  const unnamed = [...entryTypes.keys()]
    .filter((name) => !followsRule(name) && !(name in EXCEPTIONS))
    .sort();
  expect(unnamed).toEqual([]);
});

it('keeps every exception exported and still needed', () => {
  const stale = Object.keys(EXCEPTIONS)
    .filter(
      (name) =>
        !entryTypes.has(name) ||
        (followsRule(name) && !KEPT_BANNED.includes(name))
    )
    .sort();
  expect(stale).toEqual([]);
});

it('bans Public, an I prefix, Id, Base, and Impl in every exported type', () => {
  const banned = [...allTypes.keys()]
    .filter((name) => BANNED.test(name) && !KEPT_BANNED.includes(name))
    .sort();
  expect(banned).toEqual([]);
});

it.each([
  'PublicState',
  'ChatPublic',
  'IConfig',
  'MessageId',
  'MessageIdConfig',
  'MessageIds',
  'MessageIdsConfig',
  'BaseItem',
  'ItemBase',
  'ChatImpl',
])('bans the name %s', (name) => {
  expect(BANNED.test(name)).toBe(true);
});

it.each([
  'PublicationConfig',
  'IFrameItem',
  'MessageID',
  'MessageIDs',
  'IdleState',
  'BaselineConfig',
  'ImplicitConfig',
])('allows the name %s', (name) => {
  expect(BANNED.test(name)).toBe(false);
});

it('exports no ChatSDK name from either package entry', () => {
  expect(
    [...entryTypes.keys()].filter((name) => /^ChatSDK/.test(name))
  ).toEqual([]);
});

/** Each `ChatUI…` or `ChatSDK…` type and the shared type it pairs with, where one is exported. */
const qualified = [...allTypes.keys()].filter((name) =>
  /^Chat(UI|SDK)[A-Z]/.test(name)
);
const pairs = qualified.flatMap((name) => {
  const subject = name.replace(/^Chat(UI|SDK)/, '');
  const shared = [subject, `Chat${subject}`].find((candidate) =>
    allTypes.has(candidate)
  );
  return shared ? [[name, shared] as const] : [];
});

it('qualifies with ChatUI only a type that has a shared pair', () => {
  const paired = new Set(pairs.map(([name]) => name));
  // Instance property types take the root name plus the property instead.
  expect(
    qualified.filter(
      (name) =>
        /^ChatUI[A-Z]/.test(name) &&
        !/^ChatUIInstance[A-Z]/.test(name) &&
        !paired.has(name)
    )
  ).toEqual([]);
});

/** Every type `type` extends, at any depth. */
function ancestors(type: ts.Type, found = new Set<ts.Symbol>()) {
  if (type.isClassOrInterface()) {
    for (const base of checker.getBaseTypes(type)) {
      const symbol = base.getSymbol();
      if (symbol && !found.has(symbol)) {
        found.add(symbol);
        ancestors(base, found);
      }
    }
  }
  return found;
}

it('pairs the qualified types with their shared types', () => {
  expect(pairs).toEqual(
    expect.arrayContaining([
      ['ChatUIConfig', 'ChatConfig'],
      ['ChatUIInstance', 'ChatInstance'],
      ['ChatUIState', 'ChatState'],
      ['ChatSDKConfig', 'ChatConfig'],
    ])
  );
});

it.each(pairs)('%s extends %s', (name, shared) => {
  const own = checker.getDeclaredTypeOfSymbol(allTypes.get(name)!);
  const pair = checker.getDeclaredTypeOfSymbol(allTypes.get(shared)!);
  if (own.isClassOrInterface()) {
    expect(ancestors(own).has(pair.getSymbol()!)).toBe(true);
    return;
  }
  // A type alias, such as the `Readonly<…>` `ChatUIState`, can't extend; it must
  // still accept every shared value and keep every shared key.
  expect(checker.isTypeAssignableTo(own, pair)).toBe(true);
  const keys = new Set(own.getProperties().map(({ name: key }) => key));
  expect(
    pair
      .getProperties()
      .map(({ name: key }) => key)
      .filter((key) => !keys.has(key))
  ).toEqual([]);
});

/** The types a declaration is built from: what an interface extends, or an alias's parts. */
function sourcesOf(declaration: ts.Declaration): readonly ts.TypeNode[] {
  if (ts.isInterfaceDeclaration(declaration)) {
    return (declaration.heritageClauses ?? []).flatMap(
      (clause): readonly ts.TypeNode[] => clause.types
    );
  }
  if (ts.isTypeAliasDeclaration(declaration)) {
    return ts.isIntersectionTypeNode(declaration.type)
      ? declaration.type.types
      : [declaration.type];
  }
  return [];
}

/** Whether `symbol` is built on `Omit`, directly or through any type it extends or aliases. */
function extendsThroughOmit(
  symbol: ts.Symbol,
  seen = new Set<ts.Symbol>()
): boolean {
  if (seen.has(symbol)) {
    return false;
  }
  seen.add(symbol);
  return (symbol.declarations ?? []).flatMap(sourcesOf).some((source) => {
    const name = ts.isExpressionWithTypeArguments(source)
      ? source.expression
      : ts.isTypeReferenceNode(source)
        ? source.typeName
        : undefined;
    const target = name && checker.getSymbolAtLocation(name);
    if (!target) {
      return false;
    }
    return (
      target.name === 'Omit' ||
      extendsThroughOmit(
        target.flags & ts.SymbolFlags.Alias
          ? checker.getAliasedSymbol(target)
          : target,
        seen
      )
    );
  });
}

it('extends no qualified type through Omit, at any depth', () => {
  expect(
    qualified.filter((name) => extendsThroughOmit(allTypes.get(name)!))
  ).toEqual([]);
});

const omitCases = typesOf(OMIT_FIXTURE);

it.each([
  'Direct',
  'ThroughParent',
  'ThroughGrandparent',
  'ThroughAlias',
  'AliasOfIntersection',
])('finds the Omit behind %s', (name) => {
  expect(extendsThroughOmit(omitCases.get(name)!)).toBe(true);
});

it.each(['Clean', 'CleanWithOmitMember'])('finds no Omit behind %s', (name) => {
  expect(extendsThroughOmit(omitCases.get(name)!)).toBe(false);
});
