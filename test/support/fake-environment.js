'use strict';

// Preloaded (node --require) into the CLI process under test.
// It replaces the interactive `prompt` module and the network layer used by
// the `neocities` client, so the CLI can run end-to-end without a TTY or the
// real neocities.org API. Everything that happens is recorded to a JSON file
// so the test can assert on it after the process exits.
//
// Configuration comes from the FAKE_CONFIG environment variable (JSON):
//   credentials  - what the fake prompt answers with
//   promptError  - if set, the fake prompt fails with this message instead
//   responses    - map of request path -> raw response body (string)
//   defaultBody  - body for any path not in `responses`
// FAKE_LOG is the path the recording is written to.

var fs = require('fs'),
    https = require('https'),
    Module = require('module'),
    EventEmitter = require('events'),
    config = JSON.parse(process.env.FAKE_CONFIG || '{}'),
    log = { promptSchemas: [], events: [] },
    originalLoad = Module._load;

process.on('exit', function () {
    fs.writeFileSync(process.env.FAKE_LOG, JSON.stringify(log));
});

Module._load = function (request) {
    if (request === 'prompt') {
        return {
            start: function () {
                log.events.push({ type: 'prompt.start' });
            },
            get: function (schema, callback) {
                log.promptSchemas.push(schema);
                setImmediate(function () {
                    if (config.promptError) {
                        callback(new Error(config.promptError));
                    } else {
                        callback(null, config.credentials);
                    }
                });
            }
        };
    }
    return originalLoad.apply(this, arguments);
};

https.request = function (options, onResponse) {
    var req = new EventEmitter();

    req.end = function () {
        log.events.push({
            type: 'request',
            method: options.method,
            host: options.host,
            path: options.path,
            auth: options.auth
        });
        setImmediate(function () {
            var res = new EventEmitter(),
                responses = config.responses || {},
                body = Object.prototype.hasOwnProperty.call(responses, options.path)
                    ? responses[options.path]
                    : config.defaultBody;

            log.events.push({ type: 'response', path: options.path });
            onResponse(res);
            res.emit('data', body);
            res.emit('end');
        });
    };

    return req;
};
