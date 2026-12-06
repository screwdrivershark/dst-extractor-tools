"use strict";
/* global fengari */

/**
 * @type {Array.<Object>}
 */
let fileData = {};

class Logger {
    /**
     * @param {HTMLElement} element
     */
    constructor(element) {
        if (!(element instanceof HTMLElement)) {
            throw new Error("Logger needs a valid DOM element.");
        }
        this.element = element;
    }

    /**
     * @param {String} type
     * @param {String} message
     */
    logMessage(type, message) {
        this.element.textContent += `[${type.toUpperCase()}] ${message}\n`;
    }

    clear() {
        this.element.innerHTML = "";
    }

    debug(message) {
        console.debug(message);
    }

    info(message) {
        this.logMessage("info", message);
    }

    warn(message) {
        this.logMessage("warn", message);
    }

    error(message) {
        this.logMessage("error", message);
    }
}

const logElement = document.querySelector("#log");
const logger = new Logger(logElement);

const copyElement = document.querySelector("#copy");
const templateElement = document.querySelector("#template");
copyElement.addEventListener("click", () => {
    const text = templateElement.value;
    navigator.clipboard.writeText(text);
});

const fileElement = document.querySelector("#file-input");
// because firefox doesn't clear input
// and clearing it makes sure that no old files are still selected.
// clearing is disabled during development.
if (window.location.hostname.includes("127.0.0.1") || window.location.hostname.includes("localhost")) {
    fileElement.addEventListener("change", handleFilesChanged);
    const e = new Event("change");
    fileElement.dispatchEvent(e);
} else {
    fileElement.value = null;
    fileElement.addEventListener("change", handleFilesChanged);
}

const searchFormElement = document.querySelector("#search");
searchFormElement.addEventListener("submit", handleSearch);

/**
 * @param {SubmitEvent} e
 */
function handleSearch(e) {
    e.preventDefault();
    logger.clear();
    templateElement.value = "";
    if (isEmpty(fileData)) {
        logger.error("No speech file was selected!");
        return;
    }

    const fileDatum = fileData[0];
    let postProcessor;
    try {
        postProcessor = getPostProcessor(fileDatum);
    } catch (error) {
        logger.debug(`postprocessor: ${error.message}`);
        logger.error(`Failed to find the quote for DESCRIBE.DEERCLOPS_EYEBALL to check wigfrid/game version.
            The quote won't get the correct umlauts (o -> ö) version`);
        return;
    }
    const inputs = getInputs();
    // describe.goldenaxe,[[File:Luxury Axe.png|32px]]Luxury Axe
    // const inputs = [
    //     { id: "describe.axe", description: "[[File:Axe.png|32px]]Axe" },
    //     { id: "describe.goldenaxe", description: "[[File:Luxury Axe.png|32px]]Luxury Axe" },
    //     { id: "battlecry.prey", description: "Battlecry (prey)" },
    // ];
    inputs.forEach(input => {
        const quoteIds = getQuoteIds(input.id);
        if (quoteIds.length === 0) {
            logger.error("No valid quote identifier was entered!");
            return;
        }
        logger.debug(`quoteIds: ${quoteIds}`);
        logger.debug(`Searching quotes for identifier "${quoteIds}".`);
        try {
            //logger.debug(`fileData 0: ${fileDatum.data}`);
            const data = searchQuote(fileDatum.data, quoteIds);
            if (typeof data == "object") {
                throw new Error("Quote identifier points to an array/table and not a single quote.");
            }
            input.result = postProcessor(data);
            //logger.debug(`data: ${data}`);
            templateElement.value += `${input.description} - "${input.result}"\n`;
        } catch (error) {
            if (error instanceof SyntaxError) {
                logger.error(`Failed to parse the speech file for ${input.id}: ${error.message}`);
            } else if (error instanceof Error) {
                logger.debug(`Could not get quote data for ${input.id}: ${error.message}`);
                logger.warn(`Failed to find the quote for ${input.id}!`);
            } else {
                // Fengari throws Lua runtime errors as plain strings, not Error objects.
                logger.error(`Failed to evaluate the speech file for ${input.id}: ${String(error)}`);
            }
        }

    });
}

/**
 * get the function to post process the quote, used for Wigfrid
 * @param {Object} fileDatum
 * @returns {Function}
 */
function getPostProcessor(fileDatum) {
    if (fileDatum.name == "wathgrithr") {
        const eyeballQuote = searchQuote(fileDatum.data, ["DESCRIBE", "DEERCLOPS_EYEBALL"]);
        if (eyeballQuote == "Delicious! I should like to share it with my new allies.") {
            logger.info("Using DST Wigfrid umlauts.");
            return umlautifyNonConsecutiveO;
        } else {
            logger.info("Using DS Wigfrid umlauts.");
            return umlautifyEveryO;
        }
    } else {
        return (s) => s;
    }
}

/**
 * @returns {Array.<Object>} each item has `id`, `description`
 */
function getInputs() {
    try {
        /** @type {string} */
        const input = document.querySelector("#structure").value;
        if (input.trim().length == 0) {
            throw new Error("Please paste some input!");
        }
        const lines = input.split("\n");
        const inputs = [];
        lines.forEach((rawLine, lineIndex) => {
            if (rawLine.trim().length == 0) {
                return;
            }
            const line = rawLine.replace(/^\s*\*\s*/, "");
            const i = line.indexOf(",");
            if (i < 0) {
                throw new Error(`line ${lineIndex} did not contain a comma`);
            }
            const id = line.slice(0, i).trim();
            const description = line.slice(i + 1).trim();
            if (description.length == 0) {
                throw new Error(`line ${lineIndex} is missing a description after the comma`);
            }
            //logger.info(id);
            //logger.info(description);
            inputs.push({ id: id, description: description });
        });
        return inputs;
    } catch (error) {
        logger.error(String(error));
        throw error;
    }
}

/**
 * @param {String} quote
 * @returns {String}
 */
function umlautifyNonConsecutiveO(quote) {
    // "Umlautify" from the DST game code
    const luaFunction = `
        return function (quote)
            local ret = ""
            local last = false
            for i = 1, #quote do
                local c = quote:sub(i,i)
                if not last and (c == "o" or c == "O") then
                    ret = ret .. ((c == "o" and "ö") or (c == "O" and "Ö") or c)
                    last = true
                else
                    ret = ret .. c
                    last = false
                end
            end
            return ret
        end
    `;
    const processed = fengari.load(luaFunction)().call(quote);
    return processed;
}

/**
 * @param {String} quote
 * @returns {String}
 */
function umlautifyEveryO(quote) {
    return quote.replaceAll("o", "ö").replaceAll("O", "Ö");
}

/**
 * @param {String} speechFileCode
 */
function getFullScript(speechFileCode) {
    // from https://gist.github.com/daurnimator/5a7fa933e96e14333962093322e0ff95/
    // as I didn't get js.createproxy(x, "object") to work.
    // Wrap the entire file in a function instead of searching for its top-level
    // `return` so the word "return" in comments/strings can't break the slice and
    // local helpers defined before the return stay in scope.
    const convertToObjectCode = `
        local js = require "js"

        local function Object(t)
            if type(t) ~= 'table' then return t end
            local o = js.new(js.global.Object)
            for k, v in pairs(t) do
                --assert(type(k) == "string" or js.typeof(k) == "symbol", "JavaScript object only has string and symbol keys")
                o[k] = Object(v)
            end
            return o
        end

        local speech = (function ()
    `;
    return convertToObjectCode + speechFileCode + `
        end)()
        return Object(speech)
    `;
}

/**
 * search through the speech file data as a lua object and try to find the quote(s) corresponding to quoteIds
 * @param {String} speechCode
 * @param {Array.<String>} quoteIds
 * @returns {String|Object} String if a single quote was identified, Object if a whole section of quotes was identified
 */
function searchQuote(speechCode, quoteIds) {
    const fullScript = getFullScript(speechCode);
    const data = fengari.load(fullScript)();
    const quoteData = quoteIds.reduce((acc, key) => acc?.[key], data);

    if (quoteData === undefined) {
        throw new Error("No data was found!");
    }
    // if it is an array of two or more strings (but as object)
    // like with describe.abigail.level1
    if (typeof quoteData === "object" && quoteData[1]) {
        throw new Error("Unsupported data, multiple quotes were found.");
    }

    return quoteData;
}

/**
 * return the strings that identify a "path" to the quotes through the tables in the speech files
 * @param {String} input
 * @returns {Array.<String>}
 */
function getQuoteIds(input) {
    const idSeparator = ".";
    const ids = input.split(idSeparator).map((id) => id.trim());
    return ids.filter((id) => id !== "").map((id) => id.toUpperCase());
}

/**
 * @param {Object} object
 * @returns {Boolean}
 */
function isEmpty(object) {
    return Object.keys(object).length === 0;
}

/**
 * @param {Array<File>} files
 */
async function readFiles(files) {
    const fileReadPromises = files.map((file) => {
        const name = getCharacterNameFromFileName(file.name);
        return file.text()
            .then((data) => ({ name: name, data: data }))
            .catch((reason) => { logger.error(`Failed to read file '${file.name}' because ${reason}`); });
    });

    return await Promise.all(fileReadPromises);
}

/**
 * @param {String} fileName must fit the format "speech_name.lua"
 * @returns {String} the character name as used in the game files
 */
function getCharacterNameFromFileName(fileName) {
    const characterName = fileName.substring(7, fileName.length - 4);
    return characterName;
}

/**
 * @param {Event} e
 */
async function handleFilesChanged(e) {
    logger.clear();
    templateElement.value = "";
    const files = Array.from(e.target.files);
    if (files.length === 0) {
        return;
    }

    const readResults = await readFiles(files);
    fileData = readResults.filter((fileDatum) => fileDatum !== undefined);
}
