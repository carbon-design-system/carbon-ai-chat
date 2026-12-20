import{Bt as e,Ft as t,Hn as n,Jt as r,Vn as i,Wt as a,ln as o,o as s,qn as c,r as l,t as u}from"./chat.cds-aichat-container-B99R0kVo.js";import{t as d}from"./chat.react-dom-renderer-CBL_m7o4.js";import{i as f,s as p,t as m}from"./client-ruJ7BoyU.js";var h=p({__cds_aichat_container_register:()=>u,default:()=>v});f(),m();var g;d();var _=g=class extends l{constructor(){super(...arguments),this._userDefinedSlotNames=[],this._writeableElementSlots=[],this._customFooterSlotNames=[],this.pluginSlotNames=[],this.pluginForwarders=new Map,this._mountHandlers=[],this.defaultViewChangeHandler=e=>{e.newViewState.mainWindow?this.classList.remove(`cds-aichat--hidden`):this.classList.add(`cds-aichat--hidden`)},this.userDefinedHandler=e=>{let{slot:t}=e.data;this._userDefinedSlotNames.includes(t)||(this._userDefinedSlotNames=[...this._userDefinedSlotNames,t])},this.customFooterHandler=e=>{let{slotName:t}=e.data;this._customFooterSlotNames.includes(t)||(this._customFooterSlotNames=[...this._customFooterSlotNames,t])},this.pluginHostController=e(this,{onSlotNamesChange:e=>{this.pluginSlotNames=e,this.syncPluginForwarders()},placeHost:e=>t(this,[e]),ownsOffer:e=>s(e,this,this.innerContainer()),shouldDefer:e=>!s(e,this,this.innerContainer())}),this.onBeforeRenderOverride=async e=>{this._instance&&this.releaseMount(),this._instance=e,typeof this.onViewPreChange==`function`&&this.subscribe({type:o.VIEW_PRE_CHANGE,handler:this.onViewPreChange}),this.subscribe({type:o.VIEW_CHANGE,handler:typeof this.onViewChange==`function`?this.onViewChange:this.defaultViewChangeHandler}),this.renderUserDefinedResponse||(this.subscribe({type:o.USER_DEFINED_RESPONSE,handler:this.userDefinedHandler}),this.subscribe({type:o.CHUNK_USER_DEFINED_RESPONSE,handler:this.userDefinedHandler})),this.renderCustomMessageFooter||this.subscribe({type:o.CUSTOM_FOOTER_SLOT,handler:this.customFooterHandler}),this.addWriteableElementSlots(),await this.onBeforeRender?.(e)}}createRenderRoot(){let e=super.createRenderRoot();return g.hideSheet&&(e.adoptedStyleSheets=[...e.adoptedStyleSheets,g.hideSheet]),e}innerContainer(){return this.renderRoot?.querySelector(`cds-aichat-container`)}connectedCallback(){super.connectedCallback(),this.pluginHostController.connect()}firstUpdated(){this.syncPluginForwarders()}syncPluginForwarders(){let e=this.renderRoot?.querySelector(`cds-aichat-container`);if(!e)return;let t=new Set(this.pluginSlotNames);for(let[e,n]of this.pluginForwarders)t.has(e)||(n.remove(),this.pluginForwarders.delete(e));for(let t of this.pluginSlotNames)if(!this.pluginForwarders.has(t)){let n=document.createElement(`slot`);n.name=t,n.slot=t,e.appendChild(n),this.pluginForwarders.set(t,n)}}disconnectedCallback(){queueMicrotask(()=>{this.isConnected||(this.pluginHostController.disconnect(),this.releaseMount())}),super.disconnectedCallback()}releaseMount(){this._instance?.off(this._mountHandlers),this._mountHandlers=[],this._userDefinedSlotNames=[],this._writeableElementSlots=[],this._customFooterSlotNames=[],this._instance=void 0}subscribe(e){this._mountHandlers.push(e),this._instance.on(e)}addWriteableElementSlots(){this._writeableElementSlots=Object.keys(this._instance.writeableElements)}render(){return c`
      <cds-aichat-container
        .config=${this.resolvedConfig}
        .header=${this.resolvedConfig.header}
        .onAfterRender=${this.onAfterRender}
        .onBeforeRender=${this.onBeforeRenderOverride}
        .element=${this}
        .renderUserDefinedResponse=${this.renderUserDefinedResponse}
        .renderCustomMessageFooter=${this.renderCustomMessageFooter}
        .renderCustomRequestFooter=${this.renderCustomRequestFooter}
        .renderUserDefinedInputNode=${this.renderUserDefinedInputNode}
        exportparts="prompt-container">
        ${this._writeableElementSlots.map(e=>c`<slot name=${e} slot=${e}></slot>`)}
        ${this.renderUserDefinedResponse?null:this._userDefinedSlotNames.map(e=>c`<slot name=${e} slot=${e}></slot>`)}
        ${this.renderCustomMessageFooter?null:this._customFooterSlotNames.map(e=>c`<div slot=${e}><slot name=${e}></slot></div>`)}
      </cds-aichat-container>
    `}};_.hideSheet=typeof CSSStyleSheet>`u`?void 0:new CSSStyleSheet,g.hideSheet?.replaceSync?.(`
      :host {
        display: block;
      }
      :host(.cds-aichat--hidden) {
        inline-size: 0 !important;
        block-size: 0 !important;
        min-inline-size: 0 !important;
        min-block-size: 0 !important;
        max-inline-size: 0 !important;
        max-block-size: 0 !important;
        overflow: hidden !important;
        display: block !important;
      }
    `),r([n({attribute:!1})],_.prototype,`onBeforeRender`,void 0),r([n({attribute:!1})],_.prototype,`onAfterRender`,void 0),r([n()],_.prototype,`onViewPreChange`,void 0),r([n()],_.prototype,`onViewChange`,void 0),r([n({attribute:!1})],_.prototype,`renderUserDefinedResponse`,void 0),r([n({attribute:!1})],_.prototype,`renderCustomMessageFooter`,void 0),r([n({attribute:!1})],_.prototype,`renderCustomRequestFooter`,void 0),r([n({attribute:!1})],_.prototype,`renderUserDefinedInputNode`,void 0),r([i()],_.prototype,`_userDefinedSlotNames`,void 0),r([i()],_.prototype,`_writeableElementSlots`,void 0),r([i()],_.prototype,`_customFooterSlotNames`,void 0),r([i()],_.prototype,`_instance`,void 0),_=g=r([a(`cds-aichat-custom-element`)],_);var v=_;export{h as t};