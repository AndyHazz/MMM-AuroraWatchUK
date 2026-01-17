const NodeHelper = require("node_helper");
const axios = require("axios");
const xml2js = require("xml2js");

module.exports = NodeHelper.create({
    start: function () {
        console.log("MMM-AuroraWatch helper started...");
        this.statusDescriptions = {}; // Initialize an object to store status descriptions
        this.statusDescriptionsReady = false; // Track if descriptions are loaded
        this.fetchStatusDescriptions(); // Fetch the status descriptions when the module starts
    },

    fetchStatusDescriptions: async function () {
        try {
            const response = await axios.get("https://aurorawatch-api.lancs.ac.uk/0.2/status-descriptions.xml");
            const result = await xml2js.parseStringPromise(response.data);

            // Validate the response structure
            if (!result || !result.status_list || !result.status_list.status) {
                console.error("Invalid status descriptions response structure");
                return;
            }

            const statuses = result.status_list.status;

            // Populate the statusDescriptions object
            statuses.forEach((status) => {
                if (status.$ && status.$.id && status.color && status.description && status.meaning) {
                    this.statusDescriptions[status.$.id] = {
                        color: status.color[0],
                        description: status.description[0],
                        meaning: status.meaning[0],
                    };
                }
            });
            this.statusDescriptionsReady = true;
            console.log("Status descriptions loaded successfully");
        } catch (error) {
            console.error("Error fetching AuroraWatch UK status descriptions:", error);
            this.statusDescriptionsReady = true; // Set to true even on error to avoid blocking
        }
    },

    socketNotificationReceived: function (notification, payload) {
        if (notification === "GET_STATUS") {
            this.getStatus(payload);
        }
    },

    getStatus: async function (url) {
        try {
            // Wait for status descriptions to be ready
            while (!this.statusDescriptionsReady) {
                await new Promise(resolve => setTimeout(resolve, 100));
            }

            const response = await axios.get(url);
            const result = await xml2js.parseStringPromise(response.data);

            // Validate the response structure
            if (!result || !result.current_status || !result.current_status.site_status ||
                !result.current_status.site_status[0] || !result.current_status.site_status[0].$) {
                console.error("Invalid current status response structure");
                return;
            }

            const status = result.current_status.site_status[0].$.status_id; // Extract the status ID

            // Ensure we have status descriptions loaded
            if (!this.statusDescriptions[status]) {
                console.warn("Status description not found for:", status);
            }

            this.sendSocketNotification("STATUS_RESULT", {
                status,
                details: this.statusDescriptions[status], // Send details directly
            });
        } catch (error) {
            console.error("Error fetching or parsing status:", error);
        }
    }
});
