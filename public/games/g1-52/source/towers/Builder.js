import Towers       from "./Towers.js";
import Data         from "../Data.js";
import Factory      from "../Factory.js";

// Utils
import Utils        from "../../utils/Utils.js";



/**
 * Defender Towers Builder
 */
export default class Builder {

    /**
     * Defender Towers Builder constructor
     * @param {Towers} parent
     */
    constructor(parent) {
        this.parent   = parent;
        this.tower    = null;
        this.row      = 1;
        this.col      = 1;
        this.top      = "0px";
        this.left     = "0px";
        this.size     = 2;
        this.range    = 120;
        this.selected = null;
        this.canPay   = true;
        this.canBuild = true;

        /** @type {HTMLElement} */
        this.towers   = document.querySelector(".towers-panel");

        /** @type {HTMLElement} */
        this.building = document.querySelector(".building");

        this.addListeners();
    }

    /**
     * Creates the event handlers and adds them
     * @returns {Void}
     */
    addListeners() {
        this._onDrag       = (e) => this.drag(e);
        this._onSelect     = (e) => this.select(e);
        this._onPreview    = (e) => this.preview(e);
        this._onHide       = (e) => this.hide(e);
        this._onTouchStart = (e) => this.onBoardTouch(e, false);
        this._onTouchMove  = (e) => this.onBoardTouch(e, false);
        this._onTouchEnd   = (e) => this.onBoardTouch(e, true);
        this._onDocCancel  = (e) => this.onOutsideInteract(e);

        document.addEventListener("mousemove",    this._onDrag);
        document.addEventListener("click",        this._onDocCancel);
        document.addEventListener("touchstart",   this._onDocCancel, { passive: true });
        this.towers.addEventListener("click",     this._onSelect);
        this.towers.addEventListener("mouseover", this._onPreview);
        this.towers.addEventListener("mouseout",  this._onHide);
        this.parent.board.board.addEventListener("touchstart", this._onTouchStart, { passive: false });
        this.parent.board.board.addEventListener("touchmove",  this._onTouchMove,  { passive: false });
        this.parent.board.board.addEventListener("touchend",   this._onTouchEnd,   { passive: false });
        this.parent.board.addListener("build",    ()  => this.build());
    }

    /**
     * Removes the events listeners
     * @returns {Void}
     */
    removeListeners() {
        document.removeEventListener("mousemove",    this._onDrag);
        document.removeEventListener("click",        this._onDocCancel);
        document.removeEventListener("touchstart",   this._onDocCancel);
        this.towers.removeEventListener("click",     this._onSelect);
        this.towers.removeEventListener("mouseover", this._onPreview);
        this.towers.removeEventListener("mouseout",  this._onHide);
        this.parent.board.board.removeEventListener("touchstart", this._onTouchStart);
        this.parent.board.board.removeEventListener("touchmove",  this._onTouchMove);
        this.parent.board.board.removeEventListener("touchend",   this._onTouchEnd);
    }

    /**
     * Deselects the active tower when clicking/tapping empty space outside the board & tower palette
     * @param {Event} event
     * @returns {Void}
     */
    onOutsideInteract(event) {
        if (!this.selected) return;
        const target = event.target;
        if (!target || !target.closest) {
            this.drop();
            return;
        }
        if (!target.closest(".board") && !target.closest(".towers-panel")) {
            this.drop();
        }
    }

    /**
     * Touch drag-to-aim and release-to-build on mobile/tablet
     * @param {TouchEvent} event
     * @param {Boolean} commit
     * @returns {Void}
     */
    onBoardTouch(event, commit) {
        if (!this.selected) return;
        const touch = (event.touches && event.touches[0]) || (event.changedTouches && event.changedTouches[0]);
        if (!touch) return;

        // If user taps an already-placed tower on tablet/phone, cancel build mode and select that tower
        if (event.type === "touchstart" && event.target && event.target.closest) {
            const placed = event.target.closest('.defenses [data-type="tower"]');
            if (placed) {
                const tower = this.parent.manager.get(Number(placed.dataset.id));
                if (tower) {
                    event.preventDefault();
                    this.drop();
                    this.parent.selection.pick(tower);
                    return;
                }
            }
        }

        event.preventDefault();
        this.drag({ clientX: touch.clientX, clientY: touch.clientY });
        if (commit && this.canBuild && this.canPay) {
            this.build();
            this.drop();
        }
    }



    /**
     * The select Tower listener
     * @param {MouseEvent} event
     * @returns {Void}
     */
    select(event) {
        const raw = Utils.getElement(event);
        const element = (raw && raw.closest && raw.closest(".tower-build")) || raw;
        if (element && element.classList && element.classList.contains("tower-build")) {
            this.selectByElement(element);
        }
    }

    /**
     * The preview Tower listener
     * @param {MouseEvent} event
     * @returns {Void}
     */
    preview(event) {
        const element = Utils.getElement(event);
        if (element.classList.contains("tower-build")) {
            this.showPreview(element);
        }
    }

    /**
     * The hide Tower listener
     * @param {MouseEvent} event
     * @returns {Void}
     */
    hide(event) {
        const element = Utils.getElement(event);
        if (element.classList.contains("tower-build")) {
            this.hidePreview();
        }
    }



    /**
     * Shows the Tower Description
     * @param {HTMLElement} element
     * @returns {Void}
     */
    showPreview(element) {
        if (!this.selected && !this.parent.selection.hasSelected) {
            this.parent.panel.previewTower(Factory.createTower(element.dataset.type));
        }
    }

    /**
     * Hides the Tower Description
     * @returns {Void}
     */
    hidePreview() {
        if (!this.selected && !this.parent.selection.hasSelected) {
            this.parent.panel.disappear();
        }
    }



    /**
     * Selects a new tower to build from a Dom Element, or it ends the builder
     * if the selected tower is the currently selected one
     * @param {HTMLElement} element
     * @returns {Void}
     */
    selectByElement(element) {
        if (this.selected !== element) {
            this.pick(element);
        } else {
            this.drop();
        }
    }

    /**
     * Selects a new tower to build from a number
     * @param {Number} type
     * @returns {Void}
     */
    selectByType(type) {
        const selects = this.towersElems;
        if (selects[type]) {
            this.pick(selects[type]);
        }
    }

    /**
     * Picks the tower and starts the Dragging
     * @param {HTMLElement} element
     * @returns {Void}
     */
    pick(element) {
        if (this.selected) {
            this.selected.classList.remove("selected");
        }
        this.parent.selection.drop();

        this.tower    = Factory.createTower(element.dataset.type);
        this.selected = element;
        this.canBuild = false;

        this.selected.classList.add("selected");
        this.parent.panel.previewTower(this.tower);

        this.initBuildingElem();
        this.setPosition(this.row, this.col);
    }

    /**
     * Drops the tower endind the drag and building process
     * @returns {Void}
     */
    drop() {
        if (this.selected) {
            this.selected.classList.remove("selected");
            this.building.style.display = "none";
            this.selected = null;
            if (!this.parent.selection.hasSelected) {
                this.parent.panel.hide();
            }
        }
    }

    /**
     * Drags the Tower around the board
     * @param {MouseEvent} event
     * @returns {Void}
     */
    drag(event) {
        if (this.selected) {
            const mouse = Utils.getMousePos(event, false);
            const board = this.parent.board.bounds;
            const scale = window.__DEFENDER_SCALE__ || 1;
            const size  = Data.squareSize;
            const top   = (mouse.top  - board.top)  / scale;
            const left  = (mouse.left - board.left) / scale;
            const row   = Math.floor(top  / size) - 1;
            const col   = Math.floor(left / size) - 1;

            if (this.row !== row || this.col !== col) {
                if (this.parent.board.inMatrix(row, col, this.size - 1)) {
                    this.setPosition(row, col);
                } else {
                    this.canBuild = false;
                    this.building.style.display = "none";
                }
            }
        }
    }

    /**
     * Moves the Tower using the keayboard
     * @param {Number} deltaX
     * @param {Number} deltaY
     * @returns {Void}
     */
    move(deltaX, deltaY) {
        if (this.row === null || this.col === null) {
            this.setPosition(1, 1);
        } else if (this.parent.board.inMatrix(this.row + deltaY, this.col + deltaX, this.size - 1)) {
            this.setPosition(this.row + deltaY, this.col + deltaX);
        }
    }

    /**
     * Updates the can build property while playing the game
     * @returns {Void}
     */
    updateBuild() {
        if (this.selected) {
            this.canBuild = this.parent.board.canBuild(this.row, this.col, this.size);
            this.setClass();
        }
    }

    /**
     * Sets the position of the tower on drag
     * @param {Number} row
     * @param {Number} col
     * @returns {Void}
     */
    setPosition(row, col) {
        this.row      = row;
        this.col      = col;
        this.top      = this.cellToPx(this.row);
        this.left     = this.cellToPx(this.col);
        this.canBuild = this.parent.board.canBuild(this.row, this.col, this.size);
        this.canPay   = this.tower.actualCost <= this.parent.score.gold;

        this.building.style.display = "block";
        this.building.style.top     = this.top;
        this.building.style.left    = this.left;

        this.setClass();
    }

    /**
     * Sets the classes on the bluiding element
     * @returns {Void}
     */
    setClass() {
        if (this.canBuild && this.canPay) {
            this.setValidClass();
        } else {
            this.setInvalidClass();
        }
    }

    /**
     * Adds the valid class and removes the invalid one
     * @returns {Void}
     */
    setValidClass() {
        this.building.classList.add("valid");
        this.building.classList.remove("invalid");
    }

    /**
     * Adds the invalid class and removes the valid one
     * @returns {Void}
     */
    setInvalidClass() {
        this.building.classList.add("invalid");
        this.building.classList.remove("valid");
    }

    /**
     * It builds the tower
     * @returns {Void}
     */
    build() {
        if (this.canBuild && this.canPay) {
            this.building.classList.remove("invalid");

            this.parent.manager.build({
                type  : this.tower.type,
                row   : this.row,
                col   : this.col,
                level : 0,
            });
        }
    }



    /**
     * Enables the Towers that can be build depending on the amount of gold
     * @param {Number} gold
     * @returns {Void}
     */
    enableBuilds(gold) {
        const selects = this.towersElems;

        for (let i = 0; i < selects.length; i += 1) {
            const type  = selects[i].dataset.type;
            const tower = Factory.createTower(type);

            if (tower.actualCost <= gold) {
                selects[i].classList.remove("disabled");
                if (this.tower && this.tower.type === type) {
                    this.setValidClass();
                    this.canPay = true;
                }
            }
        }
    }

    /**
     * Disables the Towers that can't be build depending on the amount of gold
     * @param {Number} gold
     * @returns {Void}
     */
    disableBuilds(gold) {
        const selects = this.towersElems;

        for (let i = 0; i < selects.length; i += 1) {
            const type  = selects[i].dataset.type;
            const tower = Factory.createTower(type);

            if (tower.actualCost > gold) {
                selects[i].classList.add("disabled");
                if (this.tower && this.tower.type === type) {
                    this.setInvalidClass();
                    this.canPay = false;
                }
            }
        }
    }



    /**
     * Initializes the building element
     * @returns {Void}
     */
    initBuildingElem() {
        this.building.classList.remove(`tower-range${Math.floor(this.range)}`);
        this.building.classList.remove(`dim${this.size}`);

        this.range = this.tower.realRange;
        this.size  = this.tower.size;

        this.building.classList.add(`tower-range${Math.floor(this.range)}`);
        this.building.classList.add(`dim${this.size}`);
    }

    /**
     * Transform a cell number to a px position
     * @param {Number} pos
     * @returns {String}
     */
    cellToPx(pos) {
        const center = (this.size * Data.squareSize) / 2;
        return Utils.toPX((pos + this.size) * Data.squareSize - center);
    }



    /**
     * Returns the Towers Element
     * @returns {HTMLElement[]}
     */
    get towersElems() {
        return Array.from(this.towers.querySelectorAll(".tower-build"));
    }

    /**
     * Returns true if there is a Tower selected
     * @returns {Boolean}
     */
    get hasSelected() {
        return this.selected !== null;
    }
}
