import Mob          from "./Mob.js";



/**
 * Defender Spawn Mob
 * @extends {Mob}
 */
export default class SpawnMob extends Mob {

    /**
     * Defender Spawn Mob constructor
     * @param {Object} data
     */
    constructor(data) {
        super();

        this.name      = "分裂怪";
        this.slogan    = "死亡分裂";
        this.text      = "被消灭后会分裂成 2 只小怪";
        this.color     = "rgb(31, 142, 30)";

        this.interval  = 1000;
        this.amount    = 5;
        this.bosses    = 1;
        this.lifeMult  = 1.8;
        this.baseSpeed = 1;
        this.money     = 2.5;
        this.defense   = 0;
        this.childName = "SpawnChild";
        this.content   = `
            <div class="spawn-head"></div>
            <div class="spawn-tail"></div>
        `;

        this.init(data);
    }
}
